<?php

namespace App\Office;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

trait Services
{
    public function tasks()
    {
        $q = DB::table('tickets as t')->leftJoin('accounts as a', 'a.id', 't.student')->leftJoin('accounts as o', 'o.id', 't.owner')
            ->select('t.*', 'a.num', 'a.name', 'o.name as officer');

        return match ($this->role) {
            'murid' => $q->where('t.student', $this->id),
            'guru' => $q->where('t.teacher', $this->id),
            'surat' => $this->scoped($q->whereIn('t.kind', array_keys(config('office.letters'))), 't.room'),
            'pengesah' => $q->whereIn('t.kind', $this->scope)->where(fn ($s) => $s->where('t.state', 'Menunggu persetujuan')->orWhere('reviewer', $this->id)),
            'siswa' => $this->scoped($q->whereNotIn('t.kind', array_keys(config('office.letters'))), 't.room'),
            'kepala' => $this->scoped($q, 't.room'),
            default => $q->whereRaw('false')
        };
    }

    public function ticketList($term = null)
    {
        $q = $this->tasks()->when($term, fn ($q) => $q->where(fn ($s) => $s->where('t.term', $term)->orWhereNull('t.term')))->orderBy('t.due')->orderByDesc('t.id');
        $rows = $q->get();
        $steps = DB::table('steps')->whereIn('ticket', $rows->pluck('id'))->when($this->can('murid'), fn ($q) => $q->where('private', false))->orderBy('id')->get()->groupBy('ticket');

        return $rows->map(function ($t) use ($steps) {
            $t->details = json_decode($t->details, true);
            if ($t->signed_at) {
                $t->retention = Carbon::parse($t->signed_at)->addYears(config('office.retention'))->toDateString();
            }
            $t->steps = collect($steps[$t->id] ?? [])->map(function ($s) {
                $s->attachment = (bool) $s->attachment;

                return $s;
            })->values();
            $t->document = (bool) $t->document && $t->state === 'Selesai';
            if ($this->can('murid')) {
                unset($t->details['maker'],$t->details['draft'],$t->details['old'],$t->details['snapshot'],$t->details['review'],$t->details['reference'],$t->owner,$t->reviewer,$t->teacher,$t->sync);
            }

            return $t;
        });
    }

    public function escalate()
    {
        $heads = DB::table('mandates as m')->join('accounts as a', 'm.person', 'a.id')->where(['a.active' => true, 'm.duty' => 'kepala'])->where('m.starts', '<=', $this->day)->where(fn ($q) => $q->whereNull('m.ends')->orWhere('m.ends', '>=', $this->day))->get(['m.person', 'm.scope']);
        foreach ($heads as $head) {
            $scope = json_decode($head->scope, true);
            $late = DB::table('tickets as t')->whereNull('closed')->where('due', '<', $this->day)->when(! in_array('*', $scope), fn ($q) => $q->whereIn('room', $scope))->whereNotExists(fn ($q) => $q->from('deliveries')->where('recipient', $head->person)->whereRaw("event=concat('late:',t.id)"))->get(['id', 'term']);
            foreach ($late as $ticket) {
                $this->notify($head->person, 'late:'.$ticket->id, 'Layanan melewati tenggat', 'Periksa TU-'.$ticket->id, $ticket->term);
            }
        }
    }

    public function nextDay()
    {
        $date = Carbon::parse($this->day);
        $holidays = DB::table('settings')->where('kind', 'Libur')->pluck('label')->all();
        for ($i = 0; $i < max(1, config('office.sla'));) {
            $date->addDay();
            if (! $date->isWeekend() && ! in_array($date->toDateString(), $holidays)) {
                $i++;
            }
        }

        return $date->toDateString();
    }

    public function openTicket()
    {
        $this->need('murid', 'siswa', 'surat');
        $r = $this->r;
        $kind = $r->kind;
        $isLetter = isset(config('office.letters')[$kind]);
        if ($this->can('surat')) {
            abort_unless($isLetter, 403);
        }
        if ($this->can('siswa')) {
            abort_if($isLetter, 403);
        }
        $r->validate(['kind' => 'required|in:'.implode(',', array_keys(config('office.letters'))).',name,num,dob,city,address,contact,attendance,grade,recovery,registration', 'reason' => 'required|string|max:1500', 'source' => 'nullable|integer']);
        $student = $term = $room = $teacher = null;
        if ($kind === 'UMUM') {
            $this->need('surat');
            $this->room('*');
            $term = $r->integer('term') ?: null;
        } else {
            $student = $this->can('murid') ? $this->id : $r->integer('student');
            $term = $r->integer('term');
            $m = DB::table('memberships')->where(compact('student', 'term'))->firstOrFail();
            $room = $m->room;
            $this->room($room);
            $a = DB::table('accounts')->where('role', 'student')->find($student) ?? abort(404);
        }
        $details = ['reason' => $r->reason];
        if ($isLetter) {
            $details += $r->validate(['recipient' => 'required|string|max:160', 'method' => 'required|in:Digital,Loket,Kirim']);
            if ($kind !== 'UMUM') {
                $this->check($r->method !== 'Kirim', 'Pilih digital atau loket.');
            }
            if ($r->source) {
                $this->need('surat');
                $record = $this->visibleRecords()->where('id', $r->source)->firstOrFail();
                $details['record'] = $record->id;
            }
        } elseif (! in_array($kind, ['recovery', 'registration'])) {
            $details += $r->validate(['proposed' => 'required|string|max:255']);
            if (in_array($kind, ['name', 'dob', 'num', 'city', 'address', 'contact'])) {
                if ($kind === 'num') {
                    $r->validate(['proposed' => 'digits:'.config('office.digits').'|unique:accounts,num']);
                }
                if ($kind === 'dob') {
                    $r->validate(['proposed' => 'date_format:Y-m-d|before:today']);
                }
                if ($kind === 'contact') {
                    $r->validate(['proposed' => 'email']);
                }
                $details['old'] = $a->$kind ?? (json_decode($a->profile)->$kind ?? null);
            } else {
                if ($kind === 'attendance') {
                    $l = DB::table('lessons')->where('state', 'Terlaksana')->find($r->integer('lesson')) ?? abort(404);
                    $details['lesson'] = $l->id;
                    $r->validate(['proposed' => 'in:Hadir,Izin,Sakit,Alpa']);
                }
                $c = DB::table('courses')->where(compact('term', 'room'))->where('id', $l->course ?? $r->integer('course'))->firstOrFail();
                $teacher = $c->owner;
                $details['course'] = $c->id;
                $this->check($teacher, 'Pengampu belum tersedia.');
            }
        }
        $data = compact('student', 'term', 'room', 'kind', 'teacher') + ['actor' => $this->id, 'due' => $this->nextDay(), 'details' => json_encode($details), 'owner' => $teacher, 'state' => $teacher ? 'Diproses' : 'Baru'];
        if (! $isLetter && $r->source) {
            $parent = $this->tasks()->where('t.id', $r->integer('source'))->where('t.student', $student)->firstOrFail();
            $data['source'] = $parent->id;
        }
        $id = DB::table('tickets')->insertGetId($data);
        $this->step($id, $data['state'], $r->reason, false, $this->file());
        if ($teacher) {
            $this->notify($teacher, 'request:'.$id, 'Koreksi akademik', 'Tinjau TU-'.$id, $term);
        }
        $this->audit('Permohonan', 'TU-'.$id);
    }

    public function step($ticket, $state, $body, $private = false, $attachment = null)
    {
        DB::table('steps')->insert(compact('ticket', 'state', 'body', 'private', 'attachment') + ['actor' => $this->id]);
    }

    public function serial($kind)
    {
        $year = (int) substr($this->day, 0, 4);
        $n = DB::selectOne('insert into registers(year,last_no) values (?,1) on conflict(year) do update set last_no=registers.last_no+1 returning last_no', [$year])->last_no;

        return strtr(config('office.format'), ['{year}' => $year, '{type}' => $kind, '{n}' => str_pad($n, 4, '0', STR_PAD_LEFT)]);
    }

    public function letterData($t)
    {
        if (! $t->student) {
            return ['kind' => 'UMUM'];
        }
        $a = DB::table('accounts')->find($t->student);
        $m = DB::table('memberships as m')->join('terms as t', 'm.term', 't.id')->where(['student' => $t->student, 'term' => $t->term])->firstOrFail();
        $reg = DB::table('registrations')->where(['student' => $t->student, 'term' => $t->term])->orderByDesc('id')->value('status');
        if ($t->kind === 'SKA') {
            $this->check($a->active && $a->standing === 'Aktif' && $reg === 'Terverifikasi' && $m->state === 'Aktif', 'Periksa status aktif, registrasi dan periode.');
        }
        if ($t->kind === 'PIN') {
            $this->check($a->standing === 'Pindah' && DB::table('ledger')->where(['entity' => 'student:'.$a->id, 'action' => 'Mutasi keluar'])->exists(), 'Keputusan pindah belum berlaku.');
        }
        if ($t->kind === 'SKL') {
            $this->check($a->standing === 'Lulus' && DB::table('ledger')->where(['entity' => 'student:'.$a->id, 'action' => 'Kelulusan'])->exists(), 'Kelulusan belum berlaku.');
        }

        return ['name' => $a->name, 'num' => $a->num, 'room' => $m->room, 'term' => $m->label, 'registration' => $reg];
    }

    public function ticket()
    {
        $r = $this->r;
        $op = $r->op;
        if ($op === 'open') {
            return $this->openTicket();
        }
        $t = $this->tasks()->where('t.id', $r->integer('id'))->lock('for update of t')->firstOrFail();
        $id = $t->id;
        $state = $t->state;
        $d = json_decode($t->details, true);
        $letter = isset(config('office.letters')[$t->kind]);
        if ($op === 'approve' && $t->number && $t->reviewer === $this->id) {
            return ['message' => $t->number];
        }
        if ($op === 'retry' && ! $t->sync) {
            return ['reload' => true];
        }
        if ($op === 'claim' && $t->owner) {
            abort(409, 'Tugas sudah diambil oleh '.$t->officer);
        }
        abort_unless($r->integer('version') === $t->version, 409, 'Tiket diperbarui. Muat ulang untuk melihat tindakan terakhir.');
        $change = ['version' => $t->version + 1];
        $private = false;
        $file = null;
        $note = $r->validate(['message' => 'nullable|string|max:6000'])['message'] ?? '';
        $explain = fn () => $this->check(mb_strlen(trim($note)) > 0, 'Tulis alasan atau petunjuk.');
        if ($this->can('murid')) {
            if ($op === 'cancel' && $state === 'Baru') {
                $state = 'Dibatalkan';
            } elseif ($op === 'reply' && $state === 'Perlu dilengkapi') {
                $explain();
                $state = 'Diproses';
                $file = $this->file();
            } else {
                abort(403);
            }
        } elseif ($op === 'retry') {
            $this->need('surat');
            $this->syncLetter($t);

            return;
        } else {
            abort_if($t->closed && $op !== 'revoke', 409);
            if (! $t->first_response && $op !== 'note') {
                $change['first_response'] = now();
            }
            if ($op === 'assign') {
                $this->need('kepala');
                abort_unless(in_array($state, ['Baru', 'Diproses']) && ! $t->teacher && ! $t->number, 403);
                $to = DB::table('accounts')->where('active', true)->find($r->integer('person')) ?? abort(404);
                $s = Access::roles($to)[$letter ? 'surat' : 'siswa'] ?? [];
                $this->check(in_array('*', $s) || in_array($t->room, $s), 'Petugas di luar cakupan.');
                $change['owner'] = $to->id;
                $state = 'Diproses';
                $this->notify($to->id, 'assign:'.$id.':'.$t->version, 'Tugas baru', 'TU-'.$id);
            } elseif ($op === 'note') {
                $explain();
                $private = true;
            } elseif ($op === 'revoke') {
                $this->need('surat');
                $explain();
                $this->check($t->number && $state === 'Selesai', 'Surat belum selesai.');
                $state = 'Dicabut';
                $new = DB::table('tickets')->insertGetId(['student' => $t->student, 'room' => $t->room, 'term' => $t->term, 'kind' => $t->kind, 'actor' => $this->id, 'source' => $id, 'due' => $this->nextDay(), 'details' => json_encode(array_diff_key($d, array_flip(['draft', 'snapshot'])))]);
                $note .= ' · Pengganti TU-'.$new;
            } elseif ($state === 'Menunggu persetujuan') {
                $this->need($letter ? 'pengesah' : 'kepala');
                abort_if(in_array($this->id, [$t->owner, $t->actor, $d['maker'] ?? null]), 403, 'Pengusul tidak boleh menyetujui sendiri.');
                $this->check(in_array($op, ['approve', 'return', 'reject']), 'Pilih keputusan.');
                if ($op !== 'approve') {
                    $explain();
                    $state = $op === 'reject' ? 'Ditolak' : 'Diproses';
                } else {
                    $change['reviewer'] = $this->id;
                    if ($letter) {
                        $this->check($this->letterData($t) == $d['snapshot'], 'Data berubah. Kembalikan untuk revisi.');
                        $change['number'] = $this->serial($t->kind);
                        $state = 'Menunggu tanda tangan';
                    } else {
                        $a = $this->current('accounts', $t->student, false);
                        $k = $t->kind;
                        $v = $d['proposed'];
                        $this->check(($a->$k ?? (json_decode($a->profile)->$k ?? null)) === ($d['old'] ?? null), 'Profil berubah, periksa kembali.');
                        $values = match ($k) {
                            'num' => ['num' => $v, 'email' => $v.'@'.config('office.domain'), 'activation' => null, 'version' => $a->version + 1],
                            'name' => ['name' => $v],
                            'city','address','dob' => ['profile->'.$k => $v],
                            'contact' => ['profile' => json_encode(array_merge(json_decode($a->profile, true), ['contact' => $v, 'verified' => false])), 'activation' => null],
                            default => abort(403)
                        };
                        DB::table('accounts')->where('id', $a->id)->update($values + ['office_version' => $a->office_version + 1]);
                        if ($k === 'num') {
                            Access::mail((json_decode($a->profile)->verified ?? false) ? json_decode($a->profile)->contact : $a->email, 'Identitas masuk telah diperbarui. Hubungi tata usaha untuk konfirmasi.');
                        }
                        $this->audit('Koreksi '.$k, 'student:'.$a->id, 'TU-'.$id);
                        $state = 'Selesai';
                    }
                }
            } else {
                if ($t->teacher) {
                    $this->need('guru');
                    abort_unless($t->teacher === $this->id, 403);
                } else {
                    $this->need($letter ? 'surat' : 'siswa');
                }
                if ($state === 'Baru' && $op === 'claim') {
                    $state = 'Diproses';
                    $change['owner'] = $this->id;
                } else {
                    abort_unless($t->owner === $this->id, 403);
                    if ($state === 'Menunggu tanda tangan' && $op === 'signed') {
                        $r->validate(['signed' => 'accepted', 'file' => ($d['method'] === 'Loket' ? 'nullable' : 'required').'|file|mimes:pdf|max:'.config('office.attachment_kb')]);
                        $change['signed_at'] = now();
                        $change['document'] = $this->file();
                        $state = $d['method'] === 'Digital' ? 'Diproses' : 'Siap diambil';
                        if ($state === 'Diproses') {
                            $change['sync'] = 'Belum tersinkron';
                        }
                    } elseif ($state === 'Siap diambil' && $op === 'handover') {
                        $explain();
                        $change['delivered'] = $note;
                        $file = $this->file(required: $t->kind === 'UMUM');
                        $state = 'Selesai';
                    } elseif ($state === 'Diproses' && ! $t->number) {
                        switch ($op) {
                            case 'more':case 'reject':$explain();
                                $state = $op === 'more' ? 'Perlu dilengkapi' : 'Ditolak';
                                break;
                            case 'finish':abort_unless(in_array($t->kind, ['attendance', 'grade', 'recovery', 'registration']), 403);
                                $explain();
                                $state = 'Selesai';
                                break;
                            case 'draft':case 'submit':
                                $r->validate(['verified' => 'accepted']);
                                if ($letter) {
                                    $d['snapshot'] = $this->letterData($t);
                                    $r->validate(['draft' => 'required|string|max:10000']);
                                    $d['draft'] = $r->draft;
                                    $private = true;
                                } else {
                                    abort_unless(in_array($t->kind, ['name', 'num', 'city', 'dob', 'address', 'contact']), 403);
                                    if (in_array($t->kind, ['name', 'num', 'dob'])) {
                                        $this->check(DB::table('steps')->where('ticket', $id)->whereNotNull('attachment')->exists(), 'Lampiran pendukung diperlukan.');
                                    }
                                }
                                $d['maker'] = $this->id;
                                $change['details'] = json_encode($d);
                                if ($op === 'submit') {
                                    $state = 'Menunggu persetujuan';
                                }break;
                            default:abort(422);
                        }
                    } else {
                        abort(409);
                    }
                }
            }
        }
        if (in_array($state, ['Ditolak', 'Selesai', 'Dibatalkan', 'Dicabut'])) {
            $change['closed'] = now();
        }
        DB::table('tickets')->where('id', $id)->update($change + compact('state'));
        $this->step($id, $state, $private && $letter && in_array($op, ['draft', 'submit']) ? 'DRAF · '.$d['draft'] : ($note ?: $state), $private, $file);
        $this->audit($op, 'TU-'.$id, $private ? null : $note, $change['version']);
        if (isset($change['sync'])) {
            $this->syncLetter(DB::table('tickets')->find($id));
        } elseif (! $private && $t->student && ! $this->can('murid')) {
            $this->notify($t->student, 'ticket:'.$id.':'.$t->version, 'TU-'.$id.' · '.$state, $note ?: 'Lihat Layanan TU.', $t->term);
        }
    }

    public function syncLetter($t)
    {
        if (! $t->sync) {
            return;
        }
        try {
            DB::transaction(function () use ($t) {
                $this->check($t->document && Storage::disk('local')->exists($t->document), 'PDF tidak tersedia.');
                $this->notify($t->student, 'letter:'.$t->id, 'Surat tersedia', $t->number, $t->term);
                DB::table('tickets')->where('id', $t->id)->update(['state' => 'Selesai', 'closed' => now(), 'sync' => null, 'attempts' => $t->attempts + 1]);
                $this->step($t->id, 'Selesai', 'Dokumen tersedia.');
            });
            $this->audit('Sinkronisasi','TU-'.$t->id);
        } catch (\Throwable $e) {
            DB::table('tickets')->where('id',$t->id)->increment('attempts');
            $this->step($t->id,'Diproses','Belum tersinkron · percobaan '.($t->attempts + 1),true);
        }
    }

    public function syncDue()
    {
        foreach (DB::table('tickets')->whereNotNull('sync')->where('attempts','<',3)->pluck('id') as $id) {
            DB::transaction(function () use ($id) {
                $this->syncLetter($this->current('tickets',$id,false));
            });
        }
    }
}

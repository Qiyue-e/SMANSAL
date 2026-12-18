<?php

namespace App\Office;

use Illuminate\Support\Facades\DB;

trait People
{
    public function directory($term)
    {
        return $this->scoped(DB::table('accounts as a')->join('memberships as m', 'a.id', 'm.student')->where('m.term', $term)->where('a.role', 'student'), 'm.room');
    }

    public function roster($term)
    {
        return $this->directory($term)->selectRaw("a.id,a.name,a.num,a.standing,a.active,m.room,a.profile->>'entry' as entry, a.office_version,
case when not a.active then 'Dinonaktifkan' when a.password is not null then 'Aktif' when a.expires>now() and a.activation is not null then 'Menunggu aktivasi' else 'Belum diundang' end as account,
coalesce((select status from registrations where student=a.id and term=m.term order by id desc limit 1),'Belum daftar ulang') as registration,
case when exists(select 1 from student_files where student=a.id) then 'Ada berkas' else 'Belum ada' end as files")->orderBy('a.name')->get();
    }

    public function people()
    {
        $this->need('siswa');
        $r = $this->r;
        $r->validate(['term' => 'required|integer', 'id' => 'required|integer', 'reason' => 'required|string|max:500']);
        $id = $r->integer('id');
        $term = $r->integer('term');
        $this->directory($term)->where('a.id', $id)->firstOrFail();
        $a = $this->current('accounts', $id, false);
        abort_if($a->office_version !== $r->integer('version'), 409, 'Data berubah. Periksa kembali profil terbaru.');
        switch ($r->op) {
            case 'register':
                $this->term($term);
                $r->validate(['status' => 'required|in:Belum daftar ulang,Perlu dilengkapi,Terverifikasi']);
                DB::table('registrations')->insert(['student' => $id, 'term' => $term, 'status' => $r->status, 'message' => $r->reason, 'actor' => $this->id]);
                $this->notify($id, 'reg:'.$term.':'.$a->office_version, 'Registrasi · '.$r->status, $r->reason, $term);
                break;
            case 'contact':
                $r->validate(['contact' => 'required|email|max:190', 'guardian' => 'nullable|string|max:150', 'verified' => 'accepted']);
                DB::table('accounts')->where('id', $id)->update(['profile' => json_encode(array_merge(json_decode($a->profile, true), ['contact' => $r->contact, 'verified' => true, 'guardian' => $r->guardian])), 'activation' => null]);
                break;
            case 'file':
                DB::table('student_files')->insert(['student' => $id, 'actor' => $this->id, 'label' => $r->reason, 'path' => $this->file(required: true)]);
                break;
            case 'invite':
                $r->validate(['verified' => 'accepted']);
                $this->check($a->active, 'Akun tidak aktif.');
                $p = json_decode($a->profile);
                Access::invite($a, true, ($p->verified ?? false) ? $p->contact : $a->email);
                break;
            case 'cancel':DB::table('accounts')->where('id', $id)->update(['activation' => null, 'expires' => null]);
                break;
            default:abort(422);
        }
        DB::table('accounts')->where('id', $id)->increment('office_version');
        $this->audit($r->op, 'student:'.$id, $r->reason, $a->office_version + 1);
    }

    public function inspectRows($rows, $kind, $term, $effective, $confirmed)
    {
        $this->term($term);
        $rooms = $this->scoped(DB::table('classrooms')->where('term', $term))->get()->keyBy('room');
        $counts = DB::table('memberships as m')->join('accounts as a', 'a.id', 'm.student')->where('term', $term)->where('a.standing', 'Aktif')->groupBy('m.room')->selectRaw('m.room,count(*) as n')->pluck('n', 'room')->all();
        $existing = DB::table('accounts')->where('role', 'student')->get(['id', 'name', 'num', 'email', 'standing', 'profile', 'office_version']);
        $numbers = $existing->keyBy('num');
        $byName = [];
        foreach ($existing as $a) {
            $byName[mb_strtolower($a->name).'|'.(json_decode($a->profile)->dob ?? '')] = $a->num;
        }
        $members = DB::table('memberships')->where('term', $term)->get()->keyBy('student');
        $errors = [];
        $output = [];
        $seen = [];
        $digits = config('office.digits');
        $targets = [];
        foreach (array_values($rows) as $i => $row) {
            $n = $i + 2;
            $num = trim((string) ($row['num'] ?? ''));
            $a = $numbers[$num] ?? null;
            $err = function ($s) use (&$errors, $n) {
                $errors[] = "Baris $n · $s";
            };
            if (! is_string($row['num'] ?? null) || ! ctype_digit($num) || strlen($num) !== $digits) {
                $err("Nomor harus teks $digits digit. Periksa nol awal di sumber.");
            }
            if (isset($seen[$num])) {
                $err('Nomor ganda dalam berkas.');
            }$seen[$num] = true;
            if ($kind === 'Tambah' && $a) {
                $err('Nomor sudah terdaftar.');
            }
            if ($kind !== 'Tambah' && ! $a) {
                $err('Nomor siswa tidak dikenal.');

                continue;
            }
            $m = $members[$a->id ?? 0] ?? null;
            if ($a) {
                $origin = $m ?? DB::table('memberships')->where('student', $a->id)->orderByDesc('term')->first();
                if (! $origin) {
                    $err('Penempatan asal belum tersedia.');

                    continue;
                }
                $this->room($origin->room);
                if (! $m && ! in_array($kind, ['Kenaikan', 'Mutasi masuk'])) {
                    $err('Siswa belum terdaftar di semester ini.');
                }
            }
            $p = json_decode($a->profile ?? '{}', true);
            $room = trim((string) ($row['room'] ?? '')) ?: ($m->room ?? '');
            $name = trim((string) ($row['name'] ?? '')) ?: ($a->name ?? '');
            $dob = ($row['dob'] ?? null) ?: ($p['dob'] ?? '');
            $entry = ($row['entry'] ?? null) ?: ($p['entry'] ?? '');
            $email = $num.'@'.config('office.domain');
            if (! empty($row['email']) && strtolower($row['email']) !== $email) {
                $err('Email harus sesuai nomor dan domain sekolah.');
            }
            if (! $name || mb_strlen($name) > 150) {
                $err('Periksa nama lengkap.');
            }
            if ($kind === 'Tambah' || ! empty($row['dob'])) {
                if (! validator(['dob' => $dob], ['dob' => 'required|date_format:Y-m-d|before:today'])->passes()) {
                    $err('Gunakan tanggal lahir YYYY-MM-DD.');
                }
            }
            if (($kind === 'Tambah' || ! empty($row['entry'])) && ! preg_match('/^\d{4}$/', (string) $entry)) {
                $err('Tahun masuk harus empat digit.');
            }
            $key = mb_strtolower($name).'|'.$dob;
            if ($dob && isset($byName[$key]) && $byName[$key] !== $num && ! $confirmed) {
                $err('Nama dan tanggal lahir sama. Tinjau kecocokan lalu konfirmasi.');
            }
            $byName[$key] = $num;
            if (! isset($rooms[$room])) {
                $err('Kelas tidak dikenal atau di luar cakupan.');
            }
            if ($m && $m->room !== $room && $kind !== 'Pindah') {
                $err('Gunakan proses pindah kelas.');
            }
            if ($kind === 'Pindah' && (! $m || $room === $m->room || $m->joined >= $effective)) {
                $err('Periksa kelas asal, tujuan dan tanggal efektif.');
            }
            if ($kind === 'Kenaikan' && $m) {
                $err('Sudah memiliki kelas pada periode tujuan.');
            }
            if ($m && $a->standing === 'Aktif') {
                $counts[$m->room] = ($counts[$m->room] ?? 1) - 1;
            }
            $standing = match ($kind) {
                'Kelulusan' => 'Lulus','Mutasi keluar' => 'Pindah','Nonaktif' => 'Nonaktif','Mutasi masuk' => 'Aktif',default => $a->standing ?? 'Aktif'
            };
            if ($standing === 'Aktif') {
                $counts[$room] = ($counts[$room] ?? 0) + 1;
            }
            $status = ($row['status'] ?? null) ?: 'Belum daftar ulang';
            if (! in_array($status, ['Terverifikasi', 'Belum daftar ulang', 'Perlu dilengkapi'])) {
                $err('Status daftar ulang tidak dikenal.');
            }
            $targets[$room][] = $n;
            if (! in_array($kind, ['Tambah', 'Perbarui'])) {
                $name = $a->name;
                $dob = $p['dob'] ?? '';
                $entry = $p['entry'] ?? '';
            }
            $output[] = ['before' => $a ? [$a->id, $a->name, $m?->room, $a->standing, $a->office_version, $p['dob'] ?? null, $p['entry'] ?? null] : null, 'after' => compact('num', 'name', 'dob', 'entry', 'email', 'room', 'standing', 'status')];
        }
        foreach ($targets as $room => $lines) {
            if (isset($rooms[$room]) && ($counts[$room] ?? 0) > $rooms[$room]->capacity) {
                $errors[] = "Kelas $room penuh. Periksa baris ".implode(', ', $lines);
            }
        }

        return ['errors' => $errors, 'rows' => $output];
    }

    public function batch()
    {
        $r = $this->r;
        $this->lock('placements');
        if (in_array($r->op, ['preview', 'submit'])) {
            $this->need('siswa');
            $v = $r->validate(['term' => 'required|integer', 'kind' => 'required|in:Tambah,Perbarui,Pindah,Kenaikan,Mutasi masuk,Mutasi keluar,Kelulusan,Nonaktif', 'effective' => 'required|date_format:Y-m-d|after_or_equal:'.$this->day, 'reason' => 'required|string|max:500', 'rows' => 'required|json']);
            $rows = json_decode($v['rows'], true);
            $this->check(is_array($rows) && count($rows) > 0 && count($rows) <= 10000, 'Pilih 1 hingga 10.000 baris.');
            validator(['rows' => $rows], ['rows.*' => 'array:num,name,entry,dob,room,status,email', 'rows.*.*' => 'nullable|string|max:180'])->validate();
            $confirmed = $r->boolean('confirmed');
            unset($v['rows']);
            $digest = hash('sha256', json_encode([$v['term'], $v['kind'], $v['effective'], $rows]));
            if ($old = DB::table('batches')->where('digest', $digest)->where('state', '!=', 'Ditolak')->first()) {
                return ['message' => 'Sudah tercatat sebagai proses #'.$old->id, 'existing' => true];
            }
            $result = $this->inspectRows($rows, $v['kind'], $v['term'], $v['effective'], $confirmed);
            $token = hash_hmac('sha256', json_encode([$digest, $result]), config('app.key'));
            if ($r->op === 'preview') {
                return $result + compact('token');
            }
            $this->check(! $result['errors'] && hash_equals($token, (string) $r->token), 'Pratinjau berubah. Periksa data kembali.');
            $r->validate(['verified' => 'accepted']);
            $reference = $this->file(required: in_array($v['kind'], ['Mutasi masuk', 'Mutasi keluar', 'Kenaikan', 'Kelulusan']));
            $id = DB::table('batches')->insertGetId($v + ['actor' => $this->id, 'payload' => json_encode(compact('rows', 'confirmed', 'result', 'reference')), 'digest' => $digest, 'state' => 'Menunggu persetujuan']);
            $this->audit('Ajukan '.$v['kind'], 'batch:'.$id, $v['reason']);

            return;
        }
        $this->need('kepala');
        $b = $this->current('batches', null, false);
        $this->check(in_array($b->state, ['Menunggu persetujuan', 'Tertahan']), 'Proses sudah ditangani.');
        abort_if($b->actor === $this->id, 403);
        $p = json_decode($b->payload, true);
        $this->batchScope($p);
        $r->validate(['op' => 'required|in:approve,reject', 'reason' => 'required|string|max:500']);
        $state = $r->op === 'reject' ? 'Ditolak' : 'Terjadwal';
        DB::table('batches')->where('id', $b->id)->update(['state' => $state, 'reviewer' => $this->id, 'digest' => $state === 'Ditolak' ? null : $b->digest]);
        $this->audit($state, 'batch:'.$b->id, $r->reason);
        if ($state === 'Terjadwal') {
            $this->executeBatch($b->id);
        }
    }

    public function batchScope($p)
    {
        foreach ($p['result']['rows'] as $row) {
            $this->room($row['after']['room']);
            if (! empty($row['before'][2])) {
                $this->room($row['before'][2]);
            }
        }
    }

    public function executeBatch($id)
    {
        $this->lock('placements');
        $b = $this->current('batches', $id, false);
        if ($b->state !== 'Terjadwal') {
            return;
        }
        $p = json_decode($b->payload, true);
        $v = $this->inspectRows($p['rows'], $b->kind, $b->term, $b->effective, $p['confirmed']);
        $this->check(! $v['errors'] && $v['rows'] == $p['result']['rows'], implode(' ', $v['errors']) ?: 'Data sumber berubah. Ajukan ulang.');
        if ($b->effective > $this->day) {
            return;
        }
        foreach ($v['rows'] as $index => $row) {
            $x = $row['after'];
            $sid = $row['before'][0] ?? null;
            $room = $x['room'];
            $term = $b->term;
            if (! $sid) {
                $sid = DB::table('accounts')->insertGetId(['name' => $x['name'], 'num' => $x['num'], 'email' => $x['email'], 'role' => 'student']);
            }
            $a = $this->current('accounts', $sid, false);
            $profile = json_decode($a->profile, true);
            $profile['dob'] = $x['dob'];
            $profile['entry'] = $x['entry'];
            $active = ($a->active || $b->kind === 'Mutasi masuk') && ($x['standing'] === 'Aktif' || ($x['standing'] === 'Lulus' && config('office.alumni')));
            DB::table('accounts')->where('id', $sid)->update(['name' => $x['name'], 'profile' => json_encode($profile), 'standing' => $x['standing'], 'active' => $active, 'office_version' => $a->office_version + 1, 'version' => $a->version + ($active ? 0 : 1)]);
            $pair = ['term' => $term, 'student' => $sid];
            $m = DB::table('memberships')->where($pair)->first();
            if ($m && $m->room !== $room) {
                DB::table('placements')->insert((array) $m + ['until_day' => $b->effective]);
            }
            if (! $m || $m->room !== $room) {
                DB::table('memberships')->updateOrInsert($pair, ['room' => $room, 'mentor' => DB::table('classrooms')->where(compact('term', 'room'))->value('mentor'), 'joined' => $b->effective]);
            }
            if (! $m || ! empty($p['rows'][$index]['status'])) {
                DB::table('registrations')->insert($pair + ['actor' => $b->actor, 'status' => $x['status'], 'message' => $b->reason]);
            }
            $this->audit($b->kind, 'student:'.$sid, 'Proses #'.$b->id);
            $this->notify($sid, 'batch:'.$id, 'Perubahan administrasi', $b->kind.' · '.$b->effective, $term);
        }
        DB::table('batches')->where('id', $id)->update(['state' => 'Selesai']);
        $this->audit('Selesai', 'batch:'.$id);
    }

    public function applyDue()
    {
        foreach (DB::table('batches')->where('state', 'Terjadwal')->where('effective','<=',$this->day)->pluck('id') as $id) {
            try {
                DB::transaction(fn () => $this->executeBatch($id));
            } catch (\Throwable $e) {
                DB::table('batches')->where('id',$id)->where('state','Terjadwal')->update(['state' => 'Tertahan']);
                $this->audit('Tertahan','batch:'.$id,'Periksa kuota, periode dan perubahan data');
            }
        }
    }
}

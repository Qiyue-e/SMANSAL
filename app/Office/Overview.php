<?php

namespace App\Office;

use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

trait Overview
{
    public function period()
    {
        return $this->r->integer('term') ?: DB::table('terms')->where('state', 'Aktif')->value('id') ?? DB::table('terms')->orderByDesc('starts')->value('id') ?? 0;
    }

    public function page($section)
    {
        $this->need(...(self::MENU[$section] ?? []));
        $term = $this->period();
        $r = $this->r;
        $menu = array_keys(array_filter(self::MENU, fn ($roles) => $this->can(...$roles)));
        $data = ['screen' => 'office', 'section' => $section, 'menu' => $menu, 'uid' => $this->id, 'name' => $this->u->name, 'unit' => $this->u->unit, 'role' => $this->role, 'roles' => array_keys($this->roles), 'scope' => $this->scope, 'duties' => config('office.duties'), 'today' => $this->day, 'zone' => config('portal.zone'), 'letters' => config('office.letters'), 'messages' => $this->messages(), 'term' => $term, 'terms' => DB::table('terms')->orderByDesc('starts')->get(['id', 'label', 'state', 'starts', 'certified_by'])];
        if ($section === 'saya') {
            $data += ['devices' => DB::table('devices')->where('person', $this->id)->orderByDesc('id')->limit(60)->get(), 'email' => $this->u->email, 'employee' => $this->u->employee];
        }
        if ($section === 'staf') {
            $data += ['staff' => DB::table('accounts')->whereIn('role', ['teacher', 'office'])->get(['id', 'name', 'unit', 'employee', 'email', 'active', 'role']), 'mandates' => DB::table('mandates')->orderByDesc('id')->get()];
        }
        if ($section === 'audit') {
            $q = DB::table('ledger')->orderByDesc('id');
            if ($this->can('sistem')) {
                $q->where(fn ($s) => $s->where('action', 'like', 'Staf %')->orWhere('action', 'Masuk staf')->orWhere('action', 'Cabut mandat'));
            } elseif (! in_array('*', $this->scope)) {
                $q->where('person', $this->id);
            }
            $data['audit'] = $q->limit(500)->get();
        }
        if ($section === 'laporan') {
            $data['reports'] = $this->reports($term);
        }
        if ($section === 'konten') {
            $data += $this->editorialData();
        }
        if ($section === 'dashboard' && $this->can('editor', 'redaksi')) {
            $data['editorial'] = DB::table('revisions')->whereIn('state', self::WORK)->get(['id', 'author', 'state', 'publish', 'failure', 'kind', DB::raw("data->>'title' as title")]);
        }
        if ($this->can('siswa', 'akademik', 'nilai', 'kepala')) {
            $data['rooms'] = $this->scoped(DB::table('classrooms')->where('term', $term))->get();
        }
        if (in_array($section, ['layanan', 'dashboard', 'surat', 'arsip']) && in_array('layanan', $menu)) {
            $data['tickets'] = $this->ticketList($term);
            if ($this->can('kepala')) {
                $data['agents'] = DB::table('accounts')->whereIn('role', ['office', 'teacher'])->where('active', true)->get(['id', 'name', 'unit']);
            }
        }
        if ($section === 'layanan' && $this->can('siswa', 'surat')) {
            $data['students'] = $this->directory($term)->get(['a.id', 'a.num', 'a.name', 'm.room']);
            $data['courses'] = $this->can('siswa') ? $this->scoped(DB::table('courses')->where('term', $term))->get() : [];
        }
        if (in_array($section, ['siswa', 'akun', 'registrasi'])) {
            $data['students'] = $this->roster($term);
            if ($r->integer('student')) {
                $id = $r->integer('student');
                $a = $this->directory($term)->where('a.id', $id)->firstOrFail(['a.name', 'a.id', 'a.num', 'a.email', 'a.profile', 'a.office_version', 'a.standing', 'm.room']);
                $a->info = json_decode($a->profile);
                unset($a->profile);
                $a->documents = DB::table('student_files')->where('student', $id)->get(['id', 'label', 'stamp']);
                $a->history = DB::table('ledger')->where('entity', 'student:'.$id)->orderByDesc('id')->get();
                $a->members = $this->scoped(DB::table('memberships')->where('student', $id))->get();
                $a->past = $this->scoped(DB::table('placements')->where('student', $id))->get();
                $a->registration = DB::table('registrations')->where('student', $id)->whereIn('term', $a->members->pluck('term'))->orderByDesc('id')->get();
                $data['detail'] = $a;
            }
        }
        if ($section === 'registrasi' || ($section === 'dashboard' && $this->can('kepala', 'siswa'))) {
            $data['batches'] = DB::table('batches')->where('term', $term)->orderByDesc('id')->get()->filter(function ($b) use ($section) {
                $p = json_decode($b->payload, true);
                try {
                    $this->batchScope($p);
                } catch (HttpException) {
                    return false;
                }
                $b->count = count($p['rows']);
                $b->reference = ! empty($p['reference']);
                unset($b->payload);
                if ($section === 'registrasi' && $this->r->integer('batch') === $b->id) {
                    $b->comparison = $p['result']['rows'];
                }

return true;
            })->values();
        }
        if (in_array($section, ['jadwal', 'dashboard']) && $this->can('akademik', 'nilai')) {
            $data += $this->syllabus($term);
            $data['teachers'] = DB::table('accounts')->where(['role' => 'teacher', 'active' => true])->get(['id', 'name']);
            $data['settings'] = DB::table('settings')->whereIn('kind', ['JP', 'Libur', 'Ruang'])->get();
        }
        if (in_array($section, ['arsip', 'surat', 'dashboard']) && $this->can('surat', 'kepala')) {
            $data['records'] = $this->visibleRecords()->orderByDesc('id')->get()->map(function ($row) {
                $row->detail = json_decode($row->detail);
                $row->steps = DB::table('record_steps')->where('record', $row->id)->orderBy('id')->get(['id', 'stamp', 'action', 'body', DB::raw('attachment IS NOT NULL AS attachment')]);

                return $row;
            });
        }
        if ($section === 'pengumuman') {
            $data['notices'] = DB::table('notices')->where(['term' => $term, 'actor' => $this->id])->orderByDesc('id')->get(['id', 'title', 'target', 'state', 'publish', 'expires', 'priority', 'audience']);
        }

        return $data;
    }

    public function reports($term)
    {
        $reports = [];
        if ($this->can('siswa', 'kepala')) {
            $list = $this->roster($term);
            $reports['Kesiswaan'] = $list->map(fn ($s) => ['nomor' => $s->num, 'nama' => $s->name, 'kelas' => $s->room, 'status' => $s->standing, 'registrasi' => $s->registration, 'berkas' => $s->files]);
            $reports['Akun'] = $list->map(fn ($s) => ['nomor' => $s->num, 'kelas' => $s->room, 'status' => $s->account]);
        }
        if ($this->can('kepala', 'siswa', 'surat', 'pengesah')) {
            $reports['Layanan'] = $this->ticketList($term)->map(fn ($s) => ['tiket' => 'TU-'.$s->id, 'jenis' => $s->kind, 'kelas' => $s->room, 'status' => $s->state, 'masuk' => $s->created_at, 'respons' => $s->first_response, 'tenggat' => $s->due, 'terlambat' => ! $s->closed && $s->due < $this->day ? 'Ya' : 'Tidak', 'nomor' => $s->number]);
            if (! $this->can('siswa')) {
                $reports['Persuratan'] = $reports['Layanan']->filter(fn ($x) => isset(config('office.letters')[$x['jenis']]))->values();
            }
            if ($this->can('surat', 'kepala')) {
                $reports['Disposisi'] = $this->visibleRecords()->get()->map(fn ($s) => ['nomor' => $s->number, 'perihal' => $s->subject, 'status' => $s->state, 'tenggat' => $s->deadline, 'terlambat' => $s->deadline < $this->day && $s->state !== 'Ditutup' ? 'Ya' : 'Tidak']);
            }
        }
        if ($this->can('akademik', 'kepala', 'nilai')) {
            $s = $this->syllabus($term);
            $reports['Akademik'] = $s['courses']->map(fn ($c) => ['kelas' => $c->room, 'mapel' => $c->name, 'murid' => $c->students, 'kapasitas' => DB::table('classrooms')->where(['term' => $term, 'room' => $c->room])->value('capacity'), 'jurnal' => $c->journals, 'presensi_kurang' => $c->missing, 'nilai_kurang' => $c->ungraded, 'bentrok' => $s['drafts']->where('course', $c->id)->sum(fn ($d) => count($d->conflicts))]);
        }
        if ($this->can('editor', 'redaksi')) {
            $stats = $this->stats()->keyBy('article');
            $reports['Konten'] = DB::table('revisions')->get()->map(fn ($x) => ['judul' => json_decode($x->data)->title, 'status' => $x->state, 'tayangan' => $stats[$x->article]->views ?? 0, 'unik' => $stats[$x->article]->readers ?? 'Data tidak tersedia']);
        }

        return $reports;
    }

    public function report()
    {
        $this->need(...self::MENU['laporan']);
        $r = $this->r;
        $term = $this->period();
        $rows = $this->reports($term)[$r->kind] ?? abort(403);
        $filtered = $rows->filter(fn ($x) => (! $r->room || ($x['kelas'] ?? null) === $r->room) && (! $r->status || ($x['status'] ?? null) === $r->status))->values();
        $this->audit('Ekspor', $r->kind, json_encode($r->only('term', 'room', 'status', 'format', 'from', 'until')));

        return ['rows' => $filtered, 'stamp' => now(config('portal.zone'))->toDateTimeString(), 'author' => $this->u->name];
    }
}

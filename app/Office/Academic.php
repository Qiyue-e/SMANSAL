<?php

namespace App\Office;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

trait Academic
{
    public function conflicts($c, $date, $start, $end, $place, $except = [])
    {
        return DB::table('lessons as l')->join('courses as c', 'c.id', 'l.course')->where('l.day', $date)->where('l.state', '!=', 'Dibatalkan')->whereNotIn('l.id', $except)
            ->where('l.starts', '<', $end)->where('l.ends', '>', $start)
            ->where(function ($q) use ($c, $place) {
                $q->whereRaw('lower(trim(l.place))=lower(trim(?))', [$place])->orWhere('c.room', $c->room);
                if ($c->owner) {
                    $q->orWhere('c.owner', $c->owner);
                } else {
                    $q->orWhere('c.teacher', $c->teacher);
                }
            })->get(['l.id', 'l.place', 'c.room', 'c.teacher', 'c.name', 'l.starts', 'l.ends', 'l.day']);
    }

    public function dates($s)
    {
        $dates = [];
        for ($d = Carbon::parse($s->first_day); $d->toDateString() <= $s->last_day; $d->addWeek()) {
            if (! DB::table('settings')->where(['kind' => 'Libur', 'label' => $d->toDateString()])->exists()) {
                $dates[] = $d->toDateString();
            }
        }

        return $dates;
    }

    public function syllabus($term)
    {
        $all = $this->scoped(DB::table('courses')->where('term', $term))->get();
        $lessons = DB::table('lessons')->whereIn('course', $all->pluck('id'))->orderBy('day')->orderBy('starts')->get(['id', 'course', 'day', 'starts', 'ends', 'place', 'topic', 'state', 'series', DB::raw('journal IS NOT NULL AS journal')]);
        foreach ($all as $c) {
            $members = DB::table('memberships as m')->join('accounts as a', 'a.id', 'm.student')->where(['m.room' => $c->room, 'm.term' => $term, 'a.standing' => 'Aktif'])->pluck('m.student');
            $done = $lessons->where('course', $c->id)->where('state', 'Terlaksana');
            $c->students = $members->count();
            $c->done = $done->count();
            $c->journals = $done->where('journal', true)->count();
            $c->missing = DB::table('lessons as l')->crossJoin('memberships as m')->join('accounts as a', 'a.id', 'm.student')->whereIn('l.id', $done->pluck('id'))->where(['m.term' => $term, 'm.room' => $c->room, 'a.standing' => 'Aktif'])->whereColumn('m.joined', '<=', 'l.day')->whereNotExists(fn ($q) => $q->from('attendance')->whereColumn('student', 'm.student')->whereColumn('lesson', 'l.id'))->count();
            $c->ungraded = $members->count() - DB::table('marks')->where('course', $c->id)->whereIn('student', $members)->count();
            $c->reminder = DB::table('ledger')->where(['action' => 'Ingatkan', 'entity' => 'course:'.$c->id])->max('stamp');
        }
        $drafts = DB::table('schedules')->whereIn('course', $all->pluck('id'))->where('state', 'Draf')->get();
        foreach ($drafts as $s) {
            $c = $all->firstWhere('id', $s->course);
            $s->days = $this->dates($s);
            $s->conflicts = [];
            foreach ($s->days as $date) {
                $s->conflicts = array_merge($s->conflicts, $this->conflicts($c, $date, $s->starts, $s->ends, $s->place)->all());
            }
        }

        return ['courses' => $all, 'lessons' => $lessons, 'drafts' => $drafts];
    }

    public function academic()
    {
        $r = $this->r;
        $op = $r->op;
        $this->need($op === 'certify' ? 'nilai' : 'akademik');
        $this->lock('schedule');
        if ($op === 'term') {
            $this->room('*');
            DB::table('terms')->insert($r->validate(['label' => 'required|string|max:100', 'starts' => 'required|date_format:Y-m-d']));
            $this->audit('Semester', $r->label);

            return;
        }
        if ($op === 'setting') {
            $this->room('*');
            $v = $r->validate(['kind' => 'required|in:Libur,JP,Ruang', 'label' => 'required|string|max:100', 'detail' => 'nullable|string|max:150']);
            if ($r->kind === 'Libur') {
                $r->validate(['label' => 'date_format:Y-m-d']);
            }
            DB::table('settings')->updateOrInsert(['kind' => $v['kind'], 'label' => $v['label']], ['detail' => $v['detail'] ?? null]);
            $this->audit('Pengaturan', $r->label);

            return;
        }
        $term = $r->integer('term');
        if (in_array($op, ['activate', 'lock', 'unlock', 'certify'])) {
            $this->room('*');
            $r->validate(['reason' => 'required|string|max:300']);
            $t = $this->current('terms', $term, false);
            if ($op === 'certify') {
                $this->term($term);
                $s = $this->syllabus($term);
                $this->check(count($s['courses']) && ! $s['courses']->contains(fn ($c) => $c->ungraded || $c->missing || $c->done !== $c->journals), 'Nilai, presensi atau jurnal belum lengkap.');
            }
            if ($op === 'activate') {
                $this->term($term);
                DB::table('terms')->where('state', 'Aktif')->update(['state' => 'Selesai']);
            }
            if ($op === 'unlock') {
                $this->check($t->state === 'Terkunci', 'Periode belum dikunci.');
            }
            DB::table('terms')->where('id', $term)->update(['state' => match ($op) {
                'activate' => 'Aktif','unlock' => 'Draf',default => 'Terkunci'
            }, 'certified_by' => $op === 'certify' ? $this->id : null]);
            $this->audit($op, 'term:'.$term, $r->reason);

            return;
        }
        $this->term($term);
        if (in_array($op, ['room', 'course'])) {
            $r->validate(['room' => 'required|string|max:40|not_regex:/^DEMO-/i']);
            $room = $r->room;
            $this->room($room);
            if ($op === 'room') {
                $this->lock('placements');
                $v = $r->validate(['mentor' => 'required|string|max:120', 'capacity' => 'required|integer|min:1|max:1000', 'level' => 'required|string|max:50']);
                $this->check($this->directory($term)->where('room', $room)->where('standing', 'Aktif')->count() <= $r->capacity, 'Kapasitas kurang.');
                DB::table('classrooms')->updateOrInsert(compact('term', 'room'), $v);
                DB::table('memberships')->where(compact('term', 'room'))->update(['mentor' => $v['mentor']]);
            } else {
                DB::table('classrooms')->where(compact('room', 'term'))->firstOrFail();
                $v = $r->validate(['code' => 'required|string|max:30', 'name' => 'required|string|max:120', 'owner' => 'required|integer|exists:accounts,id,role,teacher']);
                $v['teacher'] = DB::table('accounts')->where('id', $v['owner'])->where('active', true)->firstOrFail()->name;
                DB::table('courses')->insert($v + compact('room', 'term'));
            }
            $this->audit($op, $term.'-'.$room);

            return;
        }
        $c = $this->scoped(DB::table('courses')->where('term', $term))->where('id', $r->integer('course'))->firstOrFail();
        $series = Str::uuid()->toString();
        $skip = [];
        $old = collect();
        $cancel = $op === 'cancel';
        if ($op === 'remind') {
            $r->validate(['message' => 'required|string|max:500']);
            $this->check($c->owner, 'Belum ada pengampu.');
            $this->notify($c->owner, Str::uuid(), 'Pengingat · '.$c->name, $r->message, $term);
            $this->audit('Ingatkan', 'course:'.$c->id);

            return;
        }
        if ($op === 'draft') {
            $v = $r->validate(['first_day' => 'required|date_format:Y-m-d', 'last_day' => 'required|date_format:Y-m-d|after_or_equal:first_day', 'starts' => 'required|date_format:H:i', 'ends' => 'required|date_format:H:i|after:starts', 'topic' => 'required|string|max:180', 'place' => 'required|string|max:250']);
            $this->check(Carbon::parse($v['first_day'])->diffInDays($v['last_day']) <= 366, 'Rentang maksimal setahun.');
            if ($r->id) {
                $s = $this->current('schedules');
                abort_unless($s->course === $c->id && $s->state === 'Draf', 403);
                DB::table('schedules')->where('id', $s->id)->update($v + ['version' => $s->version + 1]);
                $id = $s->id;
            } else {
                $id = DB::table('schedules')->insertGetId($v + ['course' => $c->id, 'series' => $series]);
            }
            $this->audit('Draf jadwal', $id);

            return;
        }
        if ($op === 'publish') {
            $s = $this->current('schedules');
            abort_unless($s->course === $c->id && $s->state === 'Draf', 409);
            $series = $s->series;
            $dates = $this->dates($s);
            $data = collect($s)->only('place', 'topic', 'starts', 'ends')->all();
        } else {
            $this->check(in_array($op, ['change', 'cancel']), 'Tindakan tidak dikenal.');
            $l = $this->current('lessons', null, false);
            abort_unless($l->course === $c->id, 403);
            $r->validate(['range' => 'required|in:one,since,period', 'end' => 'required_if:range,period|nullable|date', 'reason' => 'required|string|max:250']);
            $q = DB::table('lessons')->where('course', $c->id)->where('state', 'Terjadwal')->whereNull('journal');
            if (! $l->series || $r->range === 'one') {
                $q->where('id', $l->id);
            } else {
                $q->where('series', $l->series)->where('day', '>=', $l->day)->when($r->range === 'period', fn ($z) => $z->where('day', '<=', $r->end));
            }
            $old = $q->orderBy('day')->lockForUpdate()->get();
            $skip = $old->pluck('id')->all();
            $dates = $old->pluck('day')->all();
            $this->check($old->count() === $r->integer('count') && substr($l->starts, 0, 5) === $r->old_start && $l->place === $r->old_place, 'Cakupan berubah. Periksa pratinjau.');
            $data = $cancel ? ['state' => 'Dibatalkan'] : $r->validate(['starts' => 'required|date_format:H:i', 'ends' => 'required|date_format:H:i|after:starts', 'place' => 'required|string|max:250']);
        }
        $this->check(count($dates) > 0, 'Tidak ada sesi yang dapat diubah.');
        foreach ($dates as $i => $day) {
            if (! $cancel) {
                $conflict = $this->conflicts($c, $day, $data['starts'], $data['ends'], $data['place'], $skip)->first();
                if ($conflict) {
                    abort(409, "Bentrok dengan {$conflict->name} · {$conflict->room} · {$conflict->teacher} · $day {$conflict->starts} · {$conflict->place}");
                }
            }
            if ($old->isEmpty()) {
                DB::table('lessons')->insert($data + ['state' => 'Terjadwal', 'series' => $series, 'course' => $c->id, 'day' => $day]);
            } else {
                DB::table('lessons')->where('id', $old[$i]->id)->update($data);
            }
        }
        if ($op === 'publish') {
            DB::table('schedules')->where('id', $s->id)->update(['state' => 'Terbit', 'version' => $s->version + 1]);
        }
        $message = implode(', ', $dates).' · '.($old->count() ? $l->starts.' '.$l->place.' → ' : '').($cancel ? 'Dibatalkan' : $data['starts'].'–'.$data['ends'].' '.$data['place']);
        $event = 'schedule:'.$series;
        foreach ($this->directory($term)->where('m.room',$c->room)->where('m.joined','<=',max($dates))->where('a.active',true)->pluck('a.id') as $id) {
            $this->notify($id,$event,'Jadwal · '.$c->name,$message,$term);
        }
        $this->audit($op,$event,$r->reason);
    }
}

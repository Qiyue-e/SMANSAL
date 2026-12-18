<?php

namespace App\Office;

use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

trait Archive
{
    public function visibleRecords()
    {
        $this->need('surat', 'kepala');

        return DB::table('records')->where(fn ($q) => $q->where('actor', $this->id)->orWhere('assigned', $this->id)->orWhere(fn ($z) => $z->whereIn('actor', DB::table('accounts')->select('id')->where('unit', $this->u->unit))->when(! $this->can('kepala'), fn ($w) => $w->where('access', 'Unit'))));
    }

    public function record()
    {
        $this->need('surat', 'kepala');
        $r = $this->r;
        $op = $r->op;
        if ($op === 'register') {
            $this->need('surat');
            $v = $r->validate(['sender' => 'required|string|max:160', 'number' => 'required|string|max:150', 'subject' => 'required|string|max:300', 'deadline' => 'required|date', 'retention' => 'required|date', 'access' => 'required|in:Unit,Terbatas']);
            $detail = $r->validate(['date' => 'required|date', 'received' => 'required|date', 'nature' => 'required|string|max:120', 'location' => 'nullable|string|max:150', 'reply' => 'nullable|string']);
            $id = DB::table('records')->insertGetId($v + ['year' => substr($r->date, 0, 4), 'actor' => $this->id, 'detail' => json_encode($detail)]);
        } else {
            $rec = $this->visibleRecords()->where('id', $r->integer('id'))->lockForUpdate()->firstOrFail();
            $id = $rec->id;
            abort_unless($rec->version === $r->integer('version') && $rec->state !== 'Ditutup', 409);
            $r->validate(['message' => 'required|string|max:2500']);
            $change = ['version' => $rec->version + 1];
            if ($op === 'assign') {
                $this->need('kepala');
                $v = $r->validate(['assigned' => 'required|integer|exists:accounts,id,active,true', 'deadline' => 'required|date']);
                $target = DB::table('accounts')->find($v['assigned']);
                $this->check(isset(Access::roles($target)['surat']), 'Pilih staf persuratan aktif.');
                $change += $v + ['state' => 'Disposisi'];
                $this->notify($target->id, 'record:'.$id.':'.$rec->version, 'Disposisi', 'Periksa agenda #'.$id);
            } elseif ($op === 'close') {
                $this->need('kepala');
                $this->check($rec->state === 'Ditindaklanjuti', 'Tunggu hasil tindak lanjut.');
                if (json_decode($rec->detail)->reply ?? false) {
                    $this->check(DB::table('tickets')->where('details->record', $id)->where('state', 'Selesai')->exists(), 'Balasan belum dikirim.');
                }
                $change['state'] = 'Ditutup';
            } else {
                abort_unless($rec->assigned === $this->id, 403);
                $change['state'] = match ($op) {
                    'accept' => 'Diterima','ask' => 'Perlu arahan','result' => 'Ditindaklanjuti',default => abort(422)
                };
            }
            DB::table('records')->where('id', $id)->update($change);
        }
        DB::table('record_steps')->insert(['record' => $id, 'actor' => $this->id, 'action' => $op, 'body' => $r->message, 'attachment' => $this->file()]);
        $this->audit($op, 'agenda:'.$id, $r->message);
    }

    public function recipients($term, $target, $audience)
    {
        $q = $this->directory($term)->join('classrooms as c', fn ($j) => $j->on('c.room', 'm.room')->on('c.term', 'm.term'))->where('a.active', true);
        match ($target) {
            'Sekolah' => $this->room('*'),
            'Tingkat' => $q->where('c.level', $audience),
            'Kelas' => $q->where('m.room', $audience),
            'Siswa' => $q->whereIn('a.num', array_map('trim', explode(',', (string) $audience))),
            default => abort(422)
        };

        return $q->distinct()->pluck('a.id');
    }

    public function notice()
    {
        $this->need('siswa', 'akademik', 'kepala');
        $r = $this->r;
        if (in_array($r->op, ['withdraw', 'archive'])) {
            $n = $this->current('notices', null, false);
            abort_unless($n->actor === $this->id, 403);
            DB::table('notices')->where('id', $n->id)->update(['state' => $r->op === 'withdraw' ? 'Ditarik' : 'Arsip']);
            $this->audit($r->op, 'notice:'.$n->id);

            return;
        }
        $v = $r->validate(['term' => 'required|integer', 'target' => 'required|string', 'audience' => 'required_unless:target,Sekolah|nullable|string|max:4000', 'title' => 'required|string|max:160', 'body' => 'required|string|max:6000', 'priority' => 'required|integer|min:0|max:9', 'publish' => 'required|date', 'expires' => 'nullable|date|after:publish']);
        $ids = $this->recipients($v['term'], $v['target'], $v['audience'] ?? '')->sort()->values();
        $this->check($ids->count() > 0, 'Tidak ada penerima yang sesuai.');
        $token = hash_hmac('sha256', json_encode([$ids, $v]), config('app.key'));
        if ($r->op === 'preview') {
            return ['count' => $ids->count(), 'token' => $token];
        }
        $this->check(hash_equals($token, (string) $r->token), 'Periksa pratinjau penerima kembali.');
        foreach (['publish', 'expires'] as $key) {
            if (! empty($v[$key])) {
                $v[$key] = Carbon::parse($v[$key], config('portal.zone'))->utc();
            }
        }
        $id = DB::table('notices')->insertGetId($v + ['attachment' => $this->file(), 'actor' => $this->id]);
        foreach ($ids->chunk(400) as $chunk) {
            DB::table('deliveries')->insert($chunk->map(fn ($p) => ['recipient' => $p, 'event' => 'notice:'.$id, 'term' => $v['term'], 'title' => $v['title'], 'body' => $v['body'], 'notice' => $id])->all());
        }
        $this->audit('Pengumuman', 'notice:'.$id);
    }

    public function inbox()
    {
        return DB::table('deliveries as d')->leftJoin('notices as n', 'n.id', 'd.notice')->where('d.recipient', $this->id)
            ->where(fn ($q) => $q->whereNull('notice')->orWhere(fn ($q) => $q->where('n.state', 'Aktif')->where('n.publish', '<=', now())->where(fn ($s) => $s->whereNull('n.expires')->orWhere('n.expires', '>', now()))));
    }

    public function messages()
    {
        return $this->inbox()->selectRaw('d.id,d.title,d.body,d.term,d.seen,d.stamp as created_at,n.attachment IS NOT NULL AS attachment,coalesce(n.priority,0) as priority')->orderByDesc('priority')->orderByDesc('d.id')->get();
    }

    public function download(Request $request, string $type, int $id)
    {
        $this->start($request);
        $file = null;
        switch ($type) {
            case 'letter':
                $q = $this->tasks()->where('t.id', $id);
                if ($this->can('murid')) {
                    $q->where('t.state', 'Selesai');
                }
                $file = $q->value('t.document');
                break;
            case 'step':
                $s = DB::table('steps')->find($id) ?? abort(404);
                abort_if($s->private && $this->can('murid'), 403);
                $this->tasks()->where('t.id', $s->ticket)->firstOrFail();
                $file = $s->attachment;
                break;
            case 'record':
                $s = DB::table('record_steps')->find($id) ?? abort(404);
                $this->visibleRecords()->where('id', $s->record)->firstOrFail();
                $file = $s->attachment;
                break;
            case 'student':
                $this->need('siswa', 'kepala');
                $s = DB::table('student_files')->find($id) ?? abort(404);
                $this->directory($request->integer('term'))->where('a.id', $s->student)->firstOrFail();
                $file = $s->path;
                break;
            case 'batch':
                $this->need('siswa', 'kepala');
                $b = DB::table('batches')->find($id) ?? abort(404);
                $p = json_decode($b->payload, true);
                $this->batchScope($p);
                $file = $p['reference'];
                break;
            case 'news':$file = $this->inbox()->where('d.id', $id)->value('n.attachment');
                break;
        }
        abort_unless($file && Storage::disk('local')->exists($file), 404);
        $this->audit('Unduh', $type.':'.$id);

        return Storage::disk('local')->download($file, 'dokumen-'.$id.'.'.pathinfo($file, PATHINFO_EXTENSION), ['Cache-Control' => 'private,no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function pupil()
    {
        $this->need('murid');

        return ['tickets' => $this->ticketList(), 'letters' => config('office.letters'), 'messages' => $this->messages(), 'registrations' => DB::table('registrations')->where('student',$this->id)->orderByDesc('id')->get(['term', 'status', 'message', 'stamp']), 'past' => DB::table('placements')->where('student',$this->id)->get()];
    }
}

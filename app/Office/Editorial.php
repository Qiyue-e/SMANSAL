<?php

namespace App\Office;

use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

trait Editorial
{
    const WORK = ['Draf', 'Ditinjau', 'Perlu revisi', 'Terjadwal', 'Gagal terbit'];

    public function media(Request $r, int $id)
    {
        $a = DB::table('assets')->find($id) ?? abort(404);
        $public = DB::table('revisions')->where('state', 'Terbit')->whereJsonContains('data->assets', $id)->exists();
        if (! $public) {
            $this->start($r);
            $this->need('editor', 'redaksi');
        }
        abort_unless(Storage::disk('local')->exists($a->path), 404);

        return response()->file(Storage::disk('local')->path($a->path), ['Cache-Control' => 'private,no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function snapshot($id, $event, $note = null)
    {
        $v = DB::table('revisions')->find($id);
        DB::table('snapshots')->insert(['actor' => $this->id, 'revision' => $id, 'version' => $v->version, 'data' => $v->data, 'action' => $event, 'note' => $note]);
        $this->audit($event, 'revision:'.$id, $note, $v->version);
    }

    public function editorialData()
    {
        $rows = DB::table('revisions')->orderByDesc('edited')->get()->map(function ($v) {
            $v->data = json_decode($v->data);

            return $v;
        });

        return ['revisions' => $rows, 'history' => DB::table('snapshots')->orderByDesc('id')->get(),
            'assets' => DB::table('assets')->orderByDesc('id')->get(['id', 'kind', 'description', 'credit', 'caption', 'size', 'consent']),
            'authors' => DB::table('accounts')->whereIn('id', DB::table('mandates')->select('person')->where('duty', 'editor')->where('starts', '<=', Access::day())->where(fn ($q) => $q->whereNull('ends')->orWhere('ends', '>=', Access::day())))->where('active', true)->pluck('name'),
            'taxonomy' => DB::table('settings')->whereIn('kind', ['Kategori', 'Tag'])->get(),
            'headlines' => DB::table('notices')->where('state', 'Aktif')->where('publish', '<=', now())->get(['id', 'title']),
            'stats' => $this->stats()];
    }

    public function stats()
    {
        $zone = config('portal.zone');
        $r = $this->r;
        $r->validate(['from' => 'nullable|date', 'until' => 'nullable|date']);
        $start = Carbon::parse($r->from ?: now($zone)->subDays($r->days === '7' ? 6 : 29), $zone)->startOfDay()->utc();
        $end = Carbon::parse($r->until ?: now($zone), $zone)->endOfDay()->utc();

        return DB::table('impressions')->whereBetween('stamp', [$start, $end])->selectRaw('article,count(*) as views,nullif(count(distinct visitor),0) as readers')->groupBy('article')->orderByDesc('views')->get();
    }

    public function ready($d, $kind)
    {
        $this->check(trim(strip_tags($d['body'] ?? '')) !== '' && ($d['summary'] ?? '') && ($d['category'] ?? '') && ($d['byline'] ?? ''), 'Lengkapi isi, ringkasan, penulis dan kategori.');
        if ($kind === 'Agenda') {
            validator($d, ['start' => 'required|date_format:Y-m-d\\TH:i', 'end' => 'required|date_format:Y-m-d\\TH:i|after:start', 'place' => 'required|string'])->validate();
        }
        if ($kind === 'Pengumuman' && ! empty($d['end'])) {
            validator($d, ['end' => 'date_format:Y-m-d\\TH:i'])->validate();
        }
        foreach ($d['assets'] ?? [] as $asset) {
            $a = DB::table('assets')->find($asset);
            $this->check($a && $a->consent && $a->credit && Storage::disk('local')->exists($a->path), 'Media atau izin belum siap.');
        }
    }

    public function content()
    {
        $this->need('editor', 'redaksi');
        $r = $this->r;
        $op = $r->op;
        $this->lock('editorial');
        if ($op === 'asset') {
            $v = $r->validate(['description' => 'required|string|max:300', 'credit' => 'required|string|max:180', 'consent' => 'required|string|max:250', 'caption' => 'nullable|string|max:12000', 'file' => 'required|file|mimes:jpeg,png,webp,mp4|max:'.config('office.media_kb')]);
            $f = $v['file'];
            unset($v['file']);
            $video = $f->getMimeType() === 'video/mp4';
            $this->check($video ? ($r->boolean('silent') || str_starts_with((string) $r->caption, 'WEBVTT')) : getimagesize($f->getRealPath()) !== false, 'Periksa gambar atau sertakan takarir WEBVTT.');
            $id = DB::table('assets')->insertGetId($v + ['actor' => $this->id, 'path' => $f->store('editorial', 'local') ?: abort(500), 'kind' => $video ? 'video' : 'photo', 'size' => $f->getSize()]);
            $this->audit('Unggah', 'asset:'.$id);

            return;
        }
        if (in_array($op, ['tax', 'removeTax', 'removeAsset'])) {
            $this->need('redaksi');
            if ($op === 'removeAsset') {
                $id = $r->integer('id');
                $this->check(! DB::table('snapshots')->whereJsonContains('data->assets', $id)->exists() && ! DB::table('revisions')->whereJsonContains('data->assets', $id)->exists(), 'Media masih dirujuk.');
                $a = $this->current('assets', $id, false);
                DB::table('assets')->where('id', $id)->delete();
                DB::afterCommit(fn () => Storage::disk('local')->delete($a->path));
            } else {
                $v = $r->validate(['kind' => 'required|in:Kategori,Tag', 'label' => 'required|string|max:90']);
                $v['label'] = Str::squish($v['label']);
                $query = DB::table('settings')->where('kind', $v['kind'])->whereRaw('lower(label)=lower(?)', [$v['label']]);
                if ($op === 'tax') {
                    if (! $query->exists()) {
                        DB::table('settings')->insert($v);
                    }
                } else {
                    $this->check(! DB::table('revisions')->whereIn('state', [...self::WORK, 'Terbit'])->where(fn ($q) => $q->whereRaw("lower(data->>'category')=lower(?)", [$v['label']])->orWhereJsonContains('data->tags', mb_strtolower($v['label'])))->exists(), 'Pindahkan artikel terkait lebih dahulu.');
                    $query->delete();
                }
            }
            $this->audit($op, 'media-taxonomy');

            return;
        }
        if ($op === 'headline') {
            $this->need('editor');
            $title = DB::table('notices')->where('id', $r->integer('id'))->where('state', 'Aktif')->where('publish', '<=', now())->firstOrFail()->title;
            $id = DB::table('revisions')->insertGetId(['slug' => Str::slug($title).'-'.Str::lower(Str::random(6)), 'kind' => 'Berita', 'author' => $this->id, 'edited' => now()->getTimestampMs(), 'data' => json_encode(compact('title'))]);
            $this->snapshot($id, 'Draf publik');

            return ['to' => '/staf/tu/konten?edit='.$id];
        }
        if ($op === 'save') {
            $this->need('editor');
            $v = $r->validate(['kind' => 'required|in:Berita,Agenda,Pengumuman', 'slug' => 'required|regex:/^[a-z0-9-]{1,150}$/', 'title' => 'required|string|max:180', 'body' => 'nullable|string|max:150000', 'summary' => 'nullable|string|max:1000', 'tags' => 'nullable|string|max:600', 'byline' => 'nullable|string|max:150', 'category' => 'nullable|string|max:100', 'seo' => 'nullable|string|max:180', 'description' => 'nullable|string|max:400', 'focus' => 'nullable|integer|min:0|max:100', 'cover' => 'nullable|integer', 'thumb' => 'nullable|integer', 'share' => 'nullable|integer', 'place' => 'nullable|string|max:200', 'start' => 'nullable|date_format:Y-m-d\\TH:i', 'end' => 'nullable|date_format:Y-m-d\\TH:i', 'suggest' => 'nullable|date', 'feature' => 'nullable|date', 'unfeature' => 'nullable|date']);
            $slug = $v['slug'];
            $kind = $v['kind'];
            unset($v['slug'],$v['kind']);
            if ($r->byline && $r->byline !== 'Redaksi Sekolah') {
                $this->check(DB::table('accounts')->where('name', $r->byline)->where('active', true)->whereIn('id', DB::table('mandates')->select('person')->where('duty', 'editor')->where('starts', '<=', Access::day())->where(fn ($q) => $q->whereNull('ends')->orWhere('ends', '>=', Access::day())))->exists(), 'Nama penulis belum diizinkan.');
            }
            $v['tags'] = collect(explode(',', (string) ($v['tags'] ?? '')))->map(fn ($t) => mb_strtolower(Str::squish($t)))->filter()->unique()->values()->all();
            foreach ($v['tags'] as $tag) {
                DB::table('settings')->insertOrIgnore(['kind' => 'Tag', 'label' => $tag]);
            }
            preg_match_all('/\[media:(\d+)\]/', $v['body'] ?? '', $found);
            $v['assets'] = array_values(array_unique(array_map('intval', array_filter([...$found[1], $r->cover, $r->thumb, $r->share]))));
            foreach (['cover', 'thumb', 'share'] as $k) {
                if ($r->$k) {
                    $this->check(DB::table('assets')->where(['kind' => 'photo', 'id' => $r->$k])->exists(), 'Pilih foto yang sudah tersedia.');
                }
            }
            if ($kind === 'Agenda') {
                $v['status'] = 'Sesuai jadwal';
            }
            $v['image'] = $r->cover ? '/media/'.$r->cover : '';
            $v['rich'] = true;
            $old = $r->id ? $this->current('revisions', null, false) : null;
            if ($old && $old->author === $this->id && $old->version !== $r->integer('version')) {
                return ['conflict' => ['slug' => $old->slug] + json_decode($old->data, true)];
            }
            if ($old) {
                abort_unless($old->author === $this->id && in_array($old->state, ['Draf', 'Perlu revisi']) && $old->kind === $kind, 403);
            }
            $article = $old->article ?? Str::uuid()->toString();
            $this->check(! DB::table('aliases')->where('slug', $slug)->where('article', '!=', $article)->exists() && ! DB::table('revisions')->where('slug', $slug)->where('article', '!=', $article)->whereIn('state', [...self::WORK, 'Terbit'])->exists(), 'Alamat sudah dipakai.');
            $version = ($old->version ?? 0) + 1;
            $values = compact('slug', 'kind', 'article', 'version') + ['data' => json_encode($v), 'author' => $this->id, 'edited' => now()->getTimestampMs(), 'state' => 'Draf'];
            if ($old) {
                $id = $old->id;
                DB::table('revisions')->where('id', $id)->update($values);
            } else {
                $id = DB::table('revisions')->insertGetId($values);
            }
            $this->snapshot($id, 'Simpan', $r->note);

            return compact('id', 'version', 'slug');
        }
        $x = $this->current('revisions');
        $id = $x->id;
        $data = json_decode($x->data, true);
        $state = $x->state;
        abort_unless(in_array($x->kind, ['Berita', 'Agenda', 'Pengumuman']), 403);
        $change = ['version' => $x->version + 1, 'edited' => now()->getTimestampMs()];
        if ($op === 'restore' || $op === 'revise') {
            $this->need('editor');
            if ($op === 'restore') {
                $s = DB::table('snapshots')->where('revision', $id)->where('id', $r->integer('snapshot'))->firstOrFail();
                $data = json_decode($s->data, true);
            }
            $this->check(! DB::table('revisions')->where('article', $x->article)->whereIn('state', self::WORK)->where('id', '!=', $id)->exists(), 'Sudah ada revisi aktif.');
            if (in_array($state, self::WORK)) {
                abort_unless($x->author === $this->id && in_array($state, ['Draf', 'Perlu revisi']), 403);
                DB::table('revisions')->where('id', $id)->update(['state' => 'Arsip']);
            }
            $id = DB::table('revisions')->insertGetId(['article' => $x->article, 'slug' => $x->slug, 'kind' => $x->kind, 'data' => json_encode($data), 'author' => $this->id, 'edited' => now()->getTimestampMs()]);
            $this->snapshot($id, 'Pulihkan', 'Dari #'.$x->id);

            return ['to' => '/staf/tu/konten?edit='.$id];
        }
        if (in_array($op, ['trash', 'submit'])) {
            $this->need('editor');
            abort_unless($x->author === $this->id && in_array($state, ['Draf', 'Perlu revisi']), 403);
            if ($op === 'submit') {
                $this->ready($data, $x->kind);
                $state = 'Ditinjau';
                foreach (DB::table('mandates')->where('duty', 'redaksi')->where('starts', '<=', Access::day())->where(fn ($q) => $q->whereNull('ends')->orWhere('ends', '>=', Access::day()))->pluck('person') as $p) {
                    $this->notify($p, 'review:'.$id.':'.$x->version, 'Tinjauan baru', $data['title']);
                }
            } else {
                $state = 'Sampah';
            }
        } else {
            $this->need('redaksi');
            abort_if($x->author === $this->id, 403, 'Tidak dapat meninjau tulisan sendiri.');
            if (in_array($op, ['return', 'withdraw', 'archive', 'unschedule'])) {
                $r->validate(['note' => 'required|string|max:800']);
                $this->check(match ($op) {
                    'return' => $state === 'Ditinjau','unschedule' => in_array($state, ['Terjadwal', 'Gagal terbit']),default => $state === 'Terbit'
                }, 'Status sudah berubah.');
                $state = match ($op) {
                    'return','unschedule' => 'Perlu revisi','withdraw' => 'Ditarik',default => 'Arsip'
                };
                $change += ['note' => $r->note, 'publish' => null];
                if ($x->author) {
                    $this->notify($x->author, 'edit:'.$id.':'.$x->version, $state, $r->note);
                }
            } elseif ($op === 'pin') {
                $this->check($state === 'Terbit' && $x->kind === 'Berita', 'Pilih berita terbit.');
                $r->validate(['first' => 'required|date', 'last' => 'required|date|after:first']);
                $from = $this->utc($r->first);
                $to = $this->utc($r->last);
                $overlap = DB::table('revisions')->where('id', '!=', $id)->where('state', 'Terbit')->where('featured_from', '<', $to)->where('featured_to', '>', $from)->first();
                if ($overlap) {
                    abort(409, json_decode($overlap->data)->title.' · '.$overlap->featured_from.' – '.$overlap->featured_to);
                }
                $change += ['featured_from' => $from, 'featured_to' => $to];
            } else {
                $this->check(in_array($state, ['Ditinjau', 'Terjadwal', 'Gagal terbit']) && in_array($op, ['schedule', 'publish', 'retry']), 'Periksa status revisi.');
                $r->validate(['verified' => 'accepted']);
                $this->ready($data, $x->kind);
                $when = $op === 'schedule' ? $this->utc($r->validate(['publish' => 'required|date'])['publish']) : now();
                $this->check($op !== 'schedule' || $when > now(), 'Pilih jadwal mendatang atau terbitkan sekarang.');
                $state = 'Terjadwal';
                $change += ['reviewer' => $this->id, 'publish' => $when, 'failure' => null];
            }
        }
        DB::table('revisions')->where('id', $id)->update($change + compact('state'));
        $this->snapshot($id, $op, $r->note);
        if ($state === 'Terjadwal') {
            $this->release($id);
        }
    }

    public function utc($time)
    {
        return Carbon::parse($time, config('portal.zone'))->utc();
    }

    public function release($id)
    {
        $this->lock('editorial');
        $x = $this->current('revisions', $id, false);
        if ($x->state !== 'Terjadwal' || now()->lt($x->publish)) {
            return;
        }
        $this->check($x->reviewer && $x->reviewer !== $x->author, 'Tinjauan belum sah.');
        $d = json_decode($x->data, true);
        $this->ready($d, $x->kind);
        $d['date'] = Carbon::parse($x->publish)->setTimezone(config('portal.zone'))->toDateString();
        DB::table('aliases')->insertOrIgnore(['slug' => $x->slug, 'article' => $x->article]);
        $this->check(DB::table('aliases')->where(['slug' => $x->slug, 'article' => $x->article])->exists(), 'Alamat dipakai artikel lain.');
        DB::table('revisions')->where(['article' => $x->article, 'state' => 'Terbit'])->update(['state' => 'Arsip']);
        DB::table('revisions')->where('id', $id)->update(['state' => 'Terbit', 'data' => json_encode($d), 'version' => $x->version + 1, 'edited' => now()->getTimestampMs()]);
        $this->snapshot($id, 'Terbit');
    }

    public function publishDue()
    {
        foreach (DB::table('revisions')->where('state', 'Terjadwal')->where('publish', '<=', now())->pluck('id') as $id) {
            try {
                DB::transaction(fn () => $this->release($id));
            } catch (\Throwable $e) {
                DB::table('revisions')->where(['id' => $id, 'state' => 'Terjadwal'])->update(['state' => 'Gagal terbit', 'failure' => 'Verifikasi media, alamat dan izin. '.now(), 'edited' => now()->getTimestampMs()]);
                $this->snapshot($id, 'Gagal terbit');
                $x = DB::table('revisions')->find($id);
                foreach ([$x->author, $x->reviewer] as $actor) {
                    if ($actor) {
                        $this->notify($actor, Str::uuid(), 'Publikasi tertunda', 'Periksa revisi #'.$id);
                    }
                }
            }
        }
    }

    public static function publicPage($r, $rows)
    {
        $assets = DB::table('assets')->whereIn('id', $rows->flatMap(fn ($v) => $v->data->assets ?? []))->get(['id', 'kind', 'description', 'credit', 'caption'])->keyBy('id');
        foreach ($rows as $x) {
            $x->data->pinned = $x->featured_from && now()->between($x->featured_from, $x->featured_to);
            $x->data->media = $assets->only($x->data->assets ?? [])->values();
        }
        if (! $r->is('informasi/*')) {
            return;
        }
        $slug = $r->segment(2);
        $row = $rows->firstWhere('slug', $slug);
        if (! $row) {
            $uuid = DB::table('aliases')->where('slug', $slug)->value('article');
            $to = $uuid ? $rows->firstWhere('article', $uuid) : null;
            if ($to) {
                return redirect('/informasi/'.$to->slug,301);
            }

            return;
        }
        if ($row->kind !== 'Berita' || ! $r->isMethod('get') || preg_match('/bot|crawler|spider|preview|prefetch/i',$r->userAgent().' '.$r->header('Purpose'))) {
            return;
        }
        $cookie = $r->cookie('school_reader');
        if (! $cookie && $r->header('DNT') !== '1') {
            Cookie::queue('school_reader',$cookie = Str::random(40),43200);
        }
        DB::table('impressions')->insert(['article' => $row->article, 'visitor' => $cookie && $r->header('DNT') !== '1' ? hash_hmac('sha256',$cookie.$row->article,config('app.key')) : null]);
    }
}

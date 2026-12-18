<?php

// Run with a dedicated local test database. All data changes are rolled back.
use App\Http\Controllers\SessionController;
use App\Http\Controllers\StaffController;
use App\Http\Controllers\StudentController;
use App\Office\Access;
use App\Office\Office;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! $app->environment('local', 'testing') || ! in_array(config('database.connections.pgsql.host'), ['localhost', '127.0.0.1', '::1'])) {
    throw new RuntimeException('Gunakan PostgreSQL lokal yang khusus untuk pengujian.');
}
$app->instance('env', 'testing');
config(['mail.default' => 'array', 'hashing.bcrypt.rounds' => 4, 'cache.default' => 'array', 'session.driver' => 'array']);
function check(bool $valid, string $label): void
{
    if (! $valid) {
        throw new RuntimeException($label);
    }
    echo "OK $label\n";
}
function input(?int $id, array $fields = []): Request
{
    $r = Request::create('/', 'POST', $fields);
    $r->setLaravelSession(app('session')->driver());
    $r->session()->flush();
    if ($id) {
        $r->session()->put(['mfa' => true, 'account' => $id, 'version' => DB::table('accounts')->find($id)->version]);
    }

    return $r;
}
function denied(callable $fn, string $label): void
{
    try {
        $fn();
    } catch (HttpException $e) {
        check(in_array($e->getStatusCode(), [403, 404]), $label);

        return;
    }
    throw new RuntimeException($label);
}
$tmp = sys_get_temp_dir().'/tu-'.bin2hex(random_bytes(8));
config(['filesystems.disks.local.root' => $tmp]);
function blocked(callable $fn, int $code, string $label): void
{
    try {
        $fn();
    } catch (HttpException $e) {
        check($e->getStatusCode() === $code, $label);

        return;
    }
    throw new RuntimeException($label);
}
DB::beginTransaction();
try {
    $staff = new StaffController;
    $auth = new SessionController;
    $portal = new StudentController;
    $account = fn ($role) => DB::table('accounts')->insertGetId([
        'name' => $role, 'role' => $role, 'email' => bin2hex(random_bytes(8)).'@example.org',
    ]);
    $admin = $account('admin');
    $teacher = $account('teacher');
    $other = $account('teacher');
    $act = fn ($who, $action, $op, $v) => (new Office)->act(input($who, ['op' => $op] + $v), $action);
    $day = Access::day();
    $reason = 'Verifikasi uji';
    $verified = '1';
    foreach (['siswa', 'surat', 'kepala', 'akademik', 'editor', 'redaksi', 'pengesah'] as $duty) {
        $person = $account('office');
        $$duty = $person;
        $act($admin, 'staff', 'mandate', compact('person', 'duty', 'reason') + ['scope' => $duty === 'pengesah' ? 'SKA' : '*', 'starts' => $day]);
    }
    $body = fn () => app('mailer')->getSymfonyTransport()->messages()->last()->getOriginalMessage()->getTextBody();
    $r = input(null);
    Access::challenge($r, DB::table('accounts')->find($admin));
    check(! SessionController::account($r), 'Sesi staf sebelum OTP');
    preg_match('/[0-9]{6}/', $body(), $pin);
    $r->merge(['pin' => $pin[0]]);
    (new Access)->verify($r);
    check(SessionController::account($r)->id === $admin, 'Verifikasi OTP staf');
    denied(fn () => (new Office)->start(input($surat))->page('akun'), 'TU01 isolasi akun');
    denied(fn () => (new Office)->start(input($admin))->page('siswa'), 'Admin teknis tidak melihat siswa');
    DB::table('terms')->where('state', 'Aktif')->update(['state' => 'Selesai']);
    $term = DB::table('terms')->insertGetId(['label' => 'Uji akses', 'starts' => '2090-01-01', 'state' => 'Aktif']);
    $room = ['room' => 'TEST-A', 'term' => $term];
    $save = fn ($id, $action, $params) => $staff->save(input($id, $params), $action);
    $num = '000'.random_int(1000000, 9999999);
    $act($akademik, 'academic', 'room', $room + ['mentor' => 'Guru', 'level' => 'X', 'capacity' => 2]);
    $row = ['num' => $num, 'name' => 'Murid uji', 'entry' => '2026', 'dob' => '2010-01-01', 'status' => 'Terverifikasi', 'room' => 'TEST-A'];
    $batch = compact('term', 'reason') + ['kind' => 'Tambah', 'effective' => $day];
    $bad = $act($siswa, 'batch', 'preview', $batch + ['rows' => json_encode([$row, ['room' => 'XYZ'] + $row])]);
    check(count($bad['errors']) >= 2 && ! DB::table('accounts')->where('num', $num)->exists(), 'TU03 baris ganda dan kelas asing');
    $batch['rows'] = json_encode([$row]);
    $preview = $act($siswa, 'batch', 'preview', $batch);
    check(! $preview['errors'] && $preview['rows'][0]['after']['num'] === $num, 'TU03 nol awal');
    $act($siswa, 'batch', 'submit', $batch + ['token' => $preview['token'], 'verified' => 1]);
    $act($kepala, 'batch', 'approve', ['id' => DB::table('batches')->where('term', $term)->value('id'), 'reason' => $reason]);
    $id = DB::table('accounts')->where('num', $num)->value('id');
    for ($i = 0; $i < 2; $i++) {
        $version = DB::table('accounts')->find($id)->office_version;
        $act($siswa, 'people', 'invite', compact('id', 'term', 'version', 'verified', 'reason'));
        $codes[] = trim(explode('#', $body())[1]);
    }
    check(! Hash::check($codes[0], DB::table('accounts')->find($id)->activation), 'TU06 undangan lama batal');
    $password = bin2hex(random_bytes(16));
    $fields = ['mode' => 'activate', 'identifier' => $num, 'code' => $codes[1], 'password' => $password, 'password_confirmation' => $password];
    $r = input(null, $fields);
    check($auth->login($r)['to'] === '/murid' && SessionController::account($r)->id === $id, 'Aktivasi murid');
    $failed = false;
    try {
        $auth->login(input(null, $fields));
    } catch (ValidationException $e) {
        $failed = true;
    }
    check($failed, 'Kode hanya bisa dipakai satu kali');
    $r = input(null, ['mode' => 'login', 'identifier' => $num.'@'.config('office.domain'), 'password' => $password]);
    check($auth->login($r)['to'] === '/murid', 'Masuk dengan email');
    $act($akademik, 'academic', 'course', $room + ['code' => 'MAT', 'name' => 'Matematika', 'teacher' => 'Guru', 'owner' => $teacher]);
    $course = DB::table('courses')->where('owner', $teacher)->value('id');
    $grade = ['course' => $course, 'student' => $id, 'score' => '87.5'];
    denied(fn () => $save($id, 'grade', $grade), 'Murid tidak dapat menulis nilai');
    denied(fn () => $save($other, 'grade', $grade), 'Guru lain tidak dapat menulis nilai');
    denied(fn () => $save($teacher, 'code', ['student' => $id]), 'Guru tidak dapat menerbitkan kode');
    $save($teacher, 'grade', $grade);
    $schedule = compact('term', 'course') + ['starts' => '08:00', 'ends' => '09:00', 'topic' => 'Pecahan', 'place' => 'A', 'first_day' => '2090-01-02', 'last_day' => '2090-01-09'];
    $act($akademik, 'academic', 'draft', $schedule);
    $sid = DB::table('schedules')->where('course', $course)->value('id');
    $act($akademik, 'academic', 'publish', compact('course', 'term') + ['id' => $sid, 'version' => 1]);
    check(DB::table('lessons')->where('course', $course)->count() === 2, 'Seri mingguan');
    $lesson = DB::table('lessons')->where('course', $course)->orderBy('day')->value('id');
    $save($teacher, 'finish', compact('course', 'lesson') + ['state' => 'Terlaksana']);
    $save($teacher, 'attendance', compact('course', 'lesson') + ['student' => $id, 'status' => 'Izin']);
    $act($akademik, 'academic', 'room', ['term' => $term, 'room' => 'TEST-B', 'capacity' => 1, 'level' => 'X', 'mentor' => 'Guru']);
    $act($akademik, 'academic', 'course', ['term' => $term, 'room' => 'TEST-B', 'name' => 'Biologi', 'code' => 'BIO', 'owner' => $teacher]);
    $courseB = DB::table('courses')->where(['room' => 'TEST-B', 'term' => $term])->value('id');
    $act($akademik, 'academic', 'draft', ['course' => $courseB, 'place' => 'B'] + $schedule);
    $conflict = ['course' => $courseB, 'term' => $term, 'id' => DB::table('schedules')->where('course', $courseB)->value('id'), 'version' => 1];
    blocked(fn () => $act($akademik, 'academic', 'publish', $conflict), 409, 'TU09 bentrok pengampu');
    $last = DB::table('lessons')->where('course', $course)->orderByDesc('day')->first();
    $act($akademik, 'academic', 'cancel', compact('course', 'term', 'reason') + ['id' => $last->id, 'old_start' => '08:00', 'old_place' => 'A', 'count' => 1, 'range' => 'one']);
    check(DB::table('lessons')->find($last->id)->state === 'Dibatalkan' && DB::table('lessons')->find($lesson)->state === 'Terlaksana', 'TU10 batal satu pertemuan');
    $student = $portal->data(DB::table('accounts')->find($id));
    check($student['courses']->first()->score == 87.5 && $student['lessons']->first()->status === 'Izin', 'Nilai dan presensi kelas sendiri');
    $outside = $account('student');
    check($portal->data(DB::table('accounts')->find($outside))['courses']->isEmpty(), 'Isolasi data antarkelas');
    $same = $account('student');
    DB::table('memberships')->insert($room + ['student' => $same, 'mentor' => 'Guru']);
    $classmate = $portal->data(DB::table('accounts')->find($same));
    check($classmate['courses']->first()->score === null && $classmate['lessons']->first()->status === null, 'Isolasi nilai dan presensi teman sekelas');
    $notice = compact('term') + ['title' => 'Info', 'body' => 'Kegiatan hari Jumat', 'target' => 'Kelas', 'audience' => 'TEST-A', 'priority' => 1, 'publish' => '2024-01-01'];
    $preview = $act($siswa, 'notice', 'preview', $notice);
    $act($siswa, 'notice', 'send', $notice + ['token' => $preview['token']]);
    check($preview['count'] === 2 && ! DB::table('deliveries')->where('recipient', $outside)->exists(), 'TU15 pengumuman kelas');
    $act($id, 'ticket', 'open', compact('term', 'lesson', 'reason') + ['kind' => 'attendance', 'proposed' => 'Hadir']);
    check(DB::table('tickets')->where('student', $id)->value('owner') === $teacher, 'TU11 diarahkan ke pengampu');
    denied(fn () => $save($siswa, 'attendance', ['course' => $course, 'lesson' => $lesson] + ['student' => $id, 'status' => 'Hadir']), 'TU11 batas wewenang');
    $save($teacher, 'attendance', compact('course', 'lesson') + ['student' => $id, 'status' => 'Hadir']);
    check(DB::table('attendance')->where('lesson', $lesson)->value('status') === 'Hadir', 'Koreksi presensi');
    $more = ['term' => $term, 'kind' => 'Tambah', 'reason' => $reason, 'effective' => $day, 'rows' => json_encode([['num' => '0000000111', 'name' => 'Uji kuota'] + $row])];
    check(str_contains(implode(' ', $act($siswa, 'batch', 'preview', $more)['errors']), 'penuh'), 'TU08 kapasitas kelas');
    $report = $act($siswa, 'report', 'export', $room + ['kind' => 'Kesiswaan', 'format' => 'xlsx']);
    check(count($report['rows']) === 2 && DB::table('ledger')->where(['action' => 'Ekspor', 'person' => $siswa])->exists(), 'TU17 filter dan audit ekspor');
    $pdf = fn () => UploadedFile::fake()->createWithContent('bukti.pdf', "%PDF-1.4\n%%EOF");
    $open = input($id, compact('term', 'reason') + ['op' => 'open', 'kind' => 'num', 'proposed' => '0000000888']);
    $open->files->set('file', $pdf());
    (new Office)->act($open, 'ticket');
    $correction = ['id' => DB::table('tickets')->where('student', $id)->max('id')];
    $act($siswa, 'ticket', 'claim', $correction + ['version' => 1]);
    $agent = $account('office');
    $act($admin, 'staff', 'mandate', compact('reason') + ['person' => $agent, 'scope' => '*', 'starts' => $day, 'duty' => 'siswa']);
    blocked(fn () => $act($agent, 'ticket', 'claim', $correction + ['version' => 1]), 409, 'TU02 klaim kedua ditolak');
    $act($siswa, 'ticket', 'submit', $correction + ['verified' => 1, 'version' => 2]);
    $act($admin, 'staff', 'mandate', compact('reason') + ['person' => $siswa, 'scope' => '*', 'starts' => $day, 'duty' => 'kepala']);
    $self = input($siswa, $correction + ['version' => 3, 'op' => 'approve']);
    $self->session()->put('duty', 'kepala');
    denied(fn () => (new Office)->act($self, 'ticket'), 'TU04 pemilik tidak dapat menyetujui sendiri');
    check(DB::table('accounts')->find($id)->num === $num, 'TU04 identitas lama tetap berlaku');
    $act($kepala, 'ticket', 'approve', $correction + ['version' => 3]);
    $num = '0000000888';
    foreach ([$num, $num.'@'.config('office.domain')] as $login) {
        $request = input(null, ['identifier' => $login, 'password' => $password, 'mode' => 'login']);
        $auth->login($request);
        check(SessionController::account($request)->id === $id && DB::table('marks')->where('student', $id)->exists(), 'TU05 identitas baru, riwayat tetap');
    }
    foreach ([1, 2] as $i) {
        $act($id, 'ticket', 'open', compact('term', 'reason') + ['kind' => 'SKA', 'method' => $i === 2 ? 'Digital' : 'Loket', 'recipient' => 'Sekolah']);
        $ticket = ['id' => DB::table('tickets')->where('student', $id)->max('id')];
        $act($surat, 'ticket', 'claim', $ticket + ['version' => 1]);
        $act($surat, 'ticket', 'submit', $ticket + ['version' => 2, 'verified' => 1, 'draft' => 'Surat keterangan']);
        $version = 3;
        if ($i === 1) {
            $act($pengesah, 'ticket', 'return', $ticket + ['version' => 3, 'message' => 'Perbaiki']);
            $entry = (new Office)->start(input($id))->pupil()['tickets']->firstWhere('id', $ticket['id']);
            check(! isset($entry->details['draft']) && ! $entry->document, 'TU13 draf tetap privat');
            $act($surat, 'ticket', 'submit', $ticket + ['version' => 4, 'verified' => 1, 'draft' => 'Perbaikan']);
            $version = 5;
        }
        $act($pengesah, 'ticket', 'approve', $ticket + ['version' => $version]);
        $numbers[] = $act($pengesah, 'ticket', 'approve', $ticket + ['version' => 3])['message'];
    }
    check(count(array_unique($numbers)) === 2, 'TU12 nomor berbeda dan persetujuan idempoten');
    $doc = 'office/retry.pdf';
    DB::table('tickets')->where($ticket)->update(['state' => 'Diproses', 'sync' => 'Belum tersinkron', 'document' => $doc]);
    $retry = $ticket + ['version' => 4];
    $act($surat, 'ticket', 'retry', $retry);
    check(DB::table('tickets')->find($ticket['id'])->attempts === 1, 'TU16 gagal saat PDF hilang');
    Storage::disk('local')->put($doc, '%PDF-1.4');
    $act($surat, 'ticket', 'retry', $retry);
    $act($surat, 'ticket', 'retry', $retry);
    check(DB::table('deliveries')->where('event', 'letter:'.$ticket['id'])->count() === 1, 'TU16 satu notifikasi');
    $act($surat, 'record', 'register', ['number' => 'UJI-1', 'sender' => 'Sekolah', 'subject' => 'Uji balasan', 'deadline' => '2020-01-01', 'date' => $day, 'received' => $day, 'nature' => 'Biasa', 'reply' => 'on', 'retention' => '2030-01-01', 'access' => 'Unit']);
    $record = ['id' => DB::table('records')->where('actor', $surat)->value('id'), 'message' => 'Tindak lanjut'];
    $act($kepala, 'record', 'assign', $record + ['version' => 1, 'assigned' => $surat, 'deadline' => '2020-01-01']);
    $act($surat, 'record', 'result', $record + ['version' => 2]);
    blocked(fn () => $act($kepala, 'record', 'close', $record + ['version' => 3]), 422, 'TU14 menunggu balasan');
    $act($editor, 'content', 'headline', ['id' => DB::table('notices')->where('term', $term)->value('id')]);
    $copy = DB::table('revisions')->where('author', $editor)->first();
    check(json_decode($copy->data, true) === ['title' => 'Info'], 'TU25 hanya judul tersalin');
    $act($editor, 'content', 'trash', ['id' => $copy->id, 'version' => 1]);
    $act($editor, 'content', 'revise', ['id' => $copy->id, 'version' => 2]);
    check(DB::table('revisions')->where(['article' => $copy->article, 'state' => 'Draf'])->exists(), 'TU26 pulihkan dari sampah');
    $article = ['slug' => 'uji-konten', 'kind' => 'Berita', 'title' => 'Kabar', 'body' => 'Berita contoh', 'summary' => 'Info', 'category' => 'Sains', 'byline' => 'Redaksi Sekolah'];
    denied(fn () => $act($surat, 'content', 'save', $article), 'TU18 akses redaksi');
    $metadata = ['description' => 'Kegiatan sekolah', 'credit' => 'Tim sekolah', 'consent' => 'Izin contoh', 'silent' => '1'];
    foreach (['png' => base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='), 'mp4' => "\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom"] as $ext => $bytes) {
        $upload = input($editor, ['op' => 'asset'] + $metadata);
        $upload->files->set('file', UploadedFile::fake()->createWithContent('uji.'.$ext, $bytes)->mimeType($ext === 'mp4' ? 'video/mp4' : 'image/png'));
        (new Office)->act($upload, 'content');
    }
    $photo = DB::table('assets')->where(['actor' => $editor, 'kind' => 'photo'])->first();
    $video = DB::table('assets')->where(['actor' => $editor, 'kind' => 'video'])->first();
    $article = ['cover' => $photo->id, 'body' => 'Kegiatan [media:'.$video->id.']', 'tags' => 'Kelas, Kelas', 'seo' => 'Kegiatan kelas'] + $article;
    $draft = $act($editor, 'content', 'save', $article);
    $saved = json_decode(DB::table('revisions')->find($draft['id'])->data);
    check(count($saved->assets) === 2 && $saved->tags === ['kelas'] && $saved->seo === 'Kegiatan kelas', 'TU19 metadata dan referensi media');
    $disk = Storage::disk('local');
    $disk->move($video->path, 'hold');
    blocked(fn () => $act($editor, 'content', 'submit', $draft), 422, 'TU20 media belum siap');
    $disk->move('hold', $video->path);
    $act($editor, 'content', 'submit', $draft);
    $review = ['version' => 2, 'verified' => 1] + $draft;
    denied(fn () => $act($editor, 'content', 'publish', $review), 'TU20 pemisahan peninjau');
    $act($redaksi, 'content', 'publish', $review);
    check(DB::table('revisions')->find($draft['id'])->state === 'Terbit', 'Penerbitan konten');
    $live = DB::table('revisions')->find($draft['id']);
    $act($redaksi, 'content', 'pin', ['id' => $live->id, 'version' => $live->version, 'first' => '2022-01-01', 'last' => '2091-12-30']);
    $rows = DB::table('revisions')->where('id', $live->id)->get();
    $rows[0]->data = json_decode($rows[0]->data);
    $read = Request::create('/informasi/uji-konten', 'GET', [], ['school_reader' => 'reader']);
    Office::publicPage($read, $rows);
    Office::publicPage($read, $rows);
    $stat = (new Office)->start(input($editor))->stats()->firstWhere('article', $live->article);
    check($stat->views === 2 && $stat->readers === 1, 'TU27 tayangan dan pembaca');
    check($rows[0]->data->pinned, 'TU24 berita unggulan');
    $act($editor, 'content', 'restore', ['id' => $live->id, 'version' => 5, 'snapshot' => DB::table('snapshots')->where('revision', $live->id)->min('id')]);
    $working = DB::table('revisions')->where(['article' => $live->article, 'state' => 'Draf'])->first();
    check($working && DB::table('revisions')->find($live->id)->state === 'Terbit', 'TU23 pemulihan menjadi draf');
    $changed = $act($editor, 'content', 'save', ['id' => $working->id, 'version' => 1, 'slug' => 'kabar-uji'] + $article);
    $act($editor, 'content', 'submit', $changed);
    $act($redaksi, 'content', 'return', ['version' => 3, 'note' => 'Lengkapi'] + $changed);
    $act($editor, 'content', 'submit', ['version' => 4] + $changed);
    blocked(fn () => $act($redaksi, 'content', 'publish', ['version' => 3, 'verified' => 1] + $changed), 409, 'TU21 revisi lama ditolak');
    $act($redaksi, 'content', 'schedule', ['version' => 5, 'verified' => 1, 'publish' => '2090-12-01'] + $changed);
    check(DB::table('revisions')->find($working->id)->state === 'Terjadwal', 'TU22 belum terbit');
    DB::table('revisions')->where('id', $working->id)->update(['publish' => now()->subMinute()]);
    $clock = (new Office)->start(input($redaksi));
    $disk->move($video->path, 'hold');
    $clock->publishDue();
    check(DB::table('revisions')->find($working->id)->state === 'Gagal terbit', 'TU28 kegagalan publikasi');
    $disk->move('hold', $video->path);
    $act($redaksi, 'content', 'retry', ['id' => $working->id, 'version' => 6, 'verified' => 1]);
    $clock->publishDue();
    $rows = DB::table('revisions')->where(['article' => $live->article, 'state' => 'Terbit'])->get();
    $rows[0]->data = json_decode($rows[0]->data);
    check(count($rows) === 1 && str_ends_with(Office::publicPage($read, $rows)->getTargetUrl(), '/informasi/kabar-uji'), 'TU22 dan TU28 satu artikel dan pengalihan alamat');
    $act($redaksi, 'content', 'withdraw', ['id' => $working->id, 'version' => $rows[0]->version, 'note' => 'Tarik']);
    check(! DB::table('revisions')->where(['article' => $live->article, 'state' => 'Terbit'])->exists(), 'TU26 penarikan');
    $move = ['kind' => 'Pindah', 'effective' => '2090-01-04', 'rows' => json_encode([['num' => $num, 'room' => 'TEST-B']])] + $batch;
    $preview = $act($siswa, 'batch', 'preview', $move);
    $act($siswa, 'batch', 'submit', $move + ['verified' => 1, 'token' => $preview['token']]);
    $act($kepala, 'batch', 'approve', ['id' => DB::table('batches')->where('term', $term)->max('id'), 'reason' => $reason]);
    check(DB::table('memberships')->where('student', $id)->value('room') === 'TEST-A', 'TU07 kelas asal sebelum tanggal efektif');
    $clock->day = '2090-01-04';
    $clock->applyDue();
    check(DB::table('memberships')->where('student', $id)->value('room') === 'TEST-B' && $portal->data(DB::table('accounts')->find($id))['lessons']->first()->status === 'Hadir', 'TU07 pindah dengan riwayat presensi');
    foreach ([$admin, $teacher, $siswa, $kepala, $surat, $akademik, $pengesah, $editor, $redaksi] as $who) {
        $o = (new Office)->start(input($who, compact('term')));
        foreach ($o->page('dashboard')['menu'] as $section) {
            $o->page($section);
        }
    }
    check(true, 'Buka seluruh menu sesuai mandat');
    if (getenv('TU_BENCH')) {
        DB::statement("INSERT INTO accounts(name,num,email,role) SELECT 'Uji '||i,'77'||lpad(i::text,8,'0'),'bench'||i||'@example.org','student' FROM generate_series(1,5000) i");
        DB::statement("INSERT INTO memberships(student,term,room,mentor) SELECT id,?,'TEST-A','Guru' FROM accounts WHERE email LIKE 'bench%@example.org'", [$term]);
        $durations = [];
        $o = (new Office)->start(input($agent,compact('term')));
        for ($i = 0; $i < 20; $i++) {
            $start = hrtime(true);
            $o->roster($term)->filter(fn ($x) => str_contains($x->name,'4999'));
            $durations[] = (hrtime(true) - $start) / 1000000;
        }
        sort($durations);
        echo 'p95 5000 siswa, server lokal '.round($durations[18],1).' ms'.PHP_EOL;
    }
    $next = bin2hex(random_bytes(16));
    $auth->password(input($id,['current_password' => $password, 'password' => $next, 'password_confirmation' => $next]));
    check(Hash::check($next,DB::table('accounts')->find($id)->password),'Penggantian password');
    DB::table('accounts')->where('id',$id)->update(['active' => false]);
    check(SessionController::account(input($id)) === null,'Akun nonaktif');
} catch (Throwable $e) {
    $failure = $e;
    echo $e->getMessage().' '.$e->getFile().':'.$e->getLine().PHP_EOL;
    foreach ($e->getTrace() as $f) {
        if (str_contains($f['file'] ?? '','/app/') || str_contains($f['file'] ?? '','/tests/')) {
            echo basename($f['file']).':'.$f['line'].PHP_EOL;
        }
    }
} finally {
    DB::rollBack();
    app('files')->deleteDirectory($tmp);
}
if (isset($failure)) {
    exit(1);
}

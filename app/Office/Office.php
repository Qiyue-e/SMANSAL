<?php

namespace App\Office;

use App\Http\Controllers\SessionController;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class Office
{
    use Academic,Archive,Editorial,Overview,People,Services;

    public $u;

    public $id;

    public $role;

    public $scope;

    public $roles;

    public $r;

    public $day;

    const MENU = [
        'dashboard' => ['siswa', 'akademik', 'surat', 'kepala', 'pengesah', 'editor', 'redaksi', 'guru', 'nilai', 'sistem'],
        'layanan' => ['siswa', 'surat', 'kepala', 'pengesah', 'guru'],
        'siswa' => ['siswa', 'kepala'], 'akun' => ['siswa'], 'registrasi' => ['siswa', 'kepala'],
        'jadwal' => ['akademik', 'nilai'], 'surat' => ['surat', 'kepala', 'pengesah'], 'arsip' => ['surat', 'kepala', 'pengesah'],
        'pengumuman' => ['siswa', 'kepala', 'akademik'], 'konten' => ['editor', 'redaksi'],
        'laporan' => ['kepala', 'siswa', 'akademik', 'surat', 'redaksi', 'editor', 'nilai', 'pengesah'],
        'staf' => ['sistem'], 'audit' => ['kepala', 'sistem'], 'saya' => ['siswa', 'akademik', 'surat', 'kepala', 'pengesah', 'editor', 'redaksi', 'guru', 'nilai', 'sistem'],
    ];

    public function start(Request $r)
    {
        $this->r = $r;
        $this->u = SessionController::requireRole($r, 'admin', 'teacher', 'office', 'student');
        $this->id = $this->u->id;
        $this->day = Access::day();
        $this->roles = Access::roles($this->u);
        $this->role = $r->session()->get('duty');
        if (! isset($this->roles[$this->role])) {
            $this->role = array_key_first($this->roles);
        }
        abort_unless($this->role, 403, 'Belum ada penugasan aktif.');
        $this->scope = array_values($this->roles[$this->role]);

        return $this;
    }

    public function can(...$roles)
    {
        return in_array($this->role, $roles, true);
    }

    public function need(...$roles)
    {
        abort_unless($this->can(...$roles), 403, 'Di luar wewenang peran ini.');
    }

    public function scoped($q, $col = 'room')
    {
        if (! in_array('*', $this->scope, true)) {
            $q->whereIn($col, $this->scope);
        }

        return $q;
    }

    public function room($room)
    {
        abort_unless(in_array('*', $this->scope, true) || in_array($room, $this->scope, true), 403, 'Di luar cakupan penugasan.');
    }

    public function check($ok, $msg)
    {
        abort_unless($ok, 422, $msg);
    }

    public function audit($action, $entity, $reason = null, $version = null)
    {
        Access::log($this->id, $action, $entity, $reason, $version);
    }

    public function lock($name)
    {
        DB::select('select pg_advisory_xact_lock(hashtext(?))', [$name]);
    }

    public function current($table, $id = null, $version = true)
    {
        $row = DB::table($table)->where('id', $id ?? $this->r->integer('id'))->lockForUpdate()->firstOrFail();
        if ($version) {
            abort_unless($row->version === $this->r->integer('version'), 409, 'Versi telah berubah. Muat ulang untuk membandingkan.');
        }

        return $row;
    }

    public function term($id)
    {
        $t = DB::table('terms')->where('id', $id)->lockForUpdate()->firstOrFail();
        $this->check($t->state !== 'Terkunci', 'Semester terkunci.');

        return $t;
    }

    public function notify($student, $event, $title, $body, $term = null, $notice = null)
    {
        DB::table('deliveries')->insertOrIgnore(compact('event', 'title', 'body', 'term', 'notice') + ['recipient' => $student]);
    }

    public function file($key = 'file', $required = false)
    {
        $this->r->validate([$key => ($required ? 'required' : 'nullable').'|file|mimes:pdf,jpeg,png,webp|max:'.config('office.attachment_kb')]);
        if (! $this->r->hasFile($key)) {
            return null;
        }

        return $this->r->file($key)->store('office', 'local') ?: abort(500);
    }

    public function staff()
    {
        $this->need('sistem');
        $r = $this->r;
        switch ($r->op) {
            case 'invite':
                $v = $r->validate(['name' => 'required|string|max:120', 'employee' => 'required|alpha_dash|max:64|unique:accounts', 'email' => 'required|email|max:150|unique:accounts', 'unit' => 'required|string|max:100', 'role' => 'required|in:teacher,office']);
                $v['email'] = strtolower($v['email']);
                $v['employee'] = strtolower($v['employee']);
                $id = DB::table('accounts')->insertGetId($v);
                Access::invite($this->current('accounts', $id, false));
                break;
            case 'mandate':
                $v = $r->validate(['person' => 'required|integer|exists:accounts,id', 'duty' => 'required|in:'.implode(',', array_keys(config('office.duties'))), 'starts' => 'required|date', 'ends' => 'nullable|date|after_or_equal:starts', 'reason' => 'required|string|max:500', 'scope' => 'required|string|max:1000']);
                $a = $this->current('accounts', $v['person'], false);
                abort_unless(in_array($a->role, ['office', 'teacher']), 403);
                $s = array_values(array_filter(array_map('trim', explode(',', $v['scope']))));
                $this->check($s, 'Isi cakupan.');
                if ($v['duty'] === 'pengesah') {
                    $this->check(! array_diff($s, array_keys(config('office.letters'))), 'Pilih mandat per jenis surat.');
                }
                $v['scope'] = json_encode($s);
                $id = DB::table('mandates')->insertGetId($v);
                break;
            case 'end':
                $id = $r->integer('id');
                $m = $this->current('mandates', $id, false);
                DB::table('mandates')->where('id', $id)->delete();
                $this->audit('Cabut mandat', $id, json_encode($m));

                return;
            case 'reset':case 'toggle':
                $r->validate(['reason' => 'required|string|max:500']);
                $a = $this->current('accounts', null, false);
                $id = $a->id;
                abort_unless(in_array($a->role, ['office', 'teacher']), 403);
                DB::table('accounts')->where('id', $id)->update(['active' => $r->op === 'reset' ? true : ! $a->active, 'version' => $a->version + 1, 'activation' => null]);
                if ($r->op === 'reset') {
                    DB::table('accounts')->where('id', $id)->update(['password' => null]);
                    Access::invite($a);
                }break;
            default:abort(422);
        }
        $this->audit('Staf '.$r->op, $id, $r->reason);
    }

    public function act(Request $r, string $action)
    {
        $this->start($r);
        try {
            $result = DB::transaction(function () use ($r, $action) {
                switch ($action) {
                    case 'role':abort_unless(isset($this->roles[$r->role]), 403);
                        $r->session()->put('duty', $r->role);

                        return ['to' => '/staf/tu'];
                    case 'devices':DB::table('accounts')->where('id', $this->id)->increment('version');
                        $r->session()->put('version', $this->u->version + 1);
                        $this->audit('Keluar perangkat lain', $this->id);
                        break;
                    case 'staff':return $this->staff();
                    case 'people':return $this->people();
                    case 'batch':return $this->batch();
                    case 'ticket':return $this->ticket();
                    case 'academic':return $this->academic();
                    case 'record':return $this->record();
                    case 'notice':return $this->notice();
                    case 'content':return $this->content();
                    case 'report':return $this->report();
                    default:abort(404);
                }
            });

            return $result ?? ['reload' => true];
        } catch (HttpExceptionInterface $e) {
            Access::log($this->id, $action.':'.substr((string) $r->string('op'), 0, 40), $r->integer('id'), null, null, 'HTTP '.$e->getStatusCode());
            throw $e;
        } catch (UniqueConstraintViolationException $e) {
            abort(409, 'Nomor, nama atau alamat sudah dipakai. Periksa data terbaru.');
        }
    }

    public static function tick()
    {
        if (! Cache::add('office-tick', true, 10)) {
            return;
        }
        $o = new self;
        $o->day = Access::day();
        $o->id = null;
        $o->role = 'clock';
        $o->scope = ['*'];
        $o->publishDue();
        $o->applyDue();
        $o->syncDue();
        if (Cache::add('office-escalate',true,300)) {
            $o->escalate();
        }
    }
}

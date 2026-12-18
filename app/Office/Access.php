<?php

namespace App\Office;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class Access
{
    public static function day()
    {
        return now(config('portal.zone'))->toDateString();
    }

    public static function log($person, $action, $entity, $reason = null, $version = null, $result = 'Berhasil')
    {
        DB::table('ledger')->insert(['person' => $person, 'action' => $action, 'entity' => (string) $entity, 'reason' => $reason, 'result' => $result, 'revision' => $version]);
    }

    public static function mail($email, $body)
    {
        abort_if(in_array(config('mail.default'), ['log', 'array']) && ! app()->environment('testing'), 503, 'Atur SMTP sekolah lebih dahulu.');
        Mail::raw($body, fn ($m) => $m->to($email)->subject('Verifikasi akun sekolah'));
    }

    public static function invite($a, $student = false, $destination = null)
    {
        $code = Str::random(32);
        $path = $student ? '/murid/masuk?mode=aktivasi' : '/admin?mode=undangan';
        DB::table('accounts')->where('id', $a->id)->update(['activation' => Hash::make($code), 'expires' => now()->addMinutes(15)]);
        self::mail($destination ?: $a->email, "Gunakan tautan berikut untuk mengatur password. Berlaku 15 menit dan hanya satu kali.\n".rtrim(config('app.url'), '/').$path.'#'.$code);
    }

    public static function challenge($r, $u)
    {
        $pin = (string) random_int(100000, 999999);
        self::mail($u->email, "Kode verifikasi masuk $pin. Berlaku 5 menit. Jangan berikan kepada siapa pun.");
        $r->session()->invalidate();
        $r->session()->put('challenge', ['id' => $u->id, 'version' => $u->version, 'expires' => time() + 300, 'hash' => Hash::make($pin), 'tries' => 0]);

        return ['to' => '/admin?mode=verifikasi'];
    }

    public function verify(Request $r)
    {
        $c = $r->session()->get('challenge');
        abort_unless($c && $c['expires'] >= time() && $c['tries'] < 5, 403, 'Kode kedaluwarsa. Masuk kembali.');
        $r->session()->increment('challenge.tries');
        abort_unless(Hash::check((string) $r->string('pin'), $c['hash']), 422, 'Kode tidak cocok.');
        $u = DB::table('accounts')->where(['id' => $c['id'], 'version' => $c['version'], 'active' => true])->firstOrFail();
        $r->session()->forget('challenge');
        $r->session()->regenerate();
        $r->session()->put(['account' => $u->id, 'version' => $u->version, 'mfa' => true]);
        DB::table('devices')->insert(['person' => $u->id, 'label' => mb_substr((string) $r->userAgent(), 0, 240), 'generation' => $u->version]);
        self::log($u->id, 'Masuk staf', $u->id);

        return ['to' => $u->role === 'teacher' ? '/akademik' : '/staf/tu'];
    }

    public static function roles($u)
    {
        if ($u->role === 'student') {
            return ['murid' => ['*']];
        }
        $roles = match ($u->role) {
            'admin' => ['sistem' => ['*']],'teacher' => ['guru' => ['*']],default => []
        };
        foreach (DB::table('mandates')->where('person', $u->id)->where('starts', '<=', self::day())->where(fn ($q) => $q->whereNull('ends')->orWhere('ends', '>=', self::day()))->get() as $m) {
            $roles[$m->duty] = array_unique(array_merge($roles[$m->duty] ?? [], json_decode($m->scope,true)));
        }

        return $roles;
    }
}

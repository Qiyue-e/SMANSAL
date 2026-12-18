<?php

namespace App\Http\Controllers;

use App\Office\Access;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

class SessionController
{
    public static function account(Request $request): ?object
    {
        if (! $request->session()->has('account')) {
            return null;
        }
        $user = DB::table('accounts')->where('id', $request->session()->get('account'))
            ->where('version', $request->session()->get('version'))->where('active', true)->first();
        if ($user && in_array($user->role, ['admin', 'office', 'teacher']) && ! $request->session()->get('mfa')) {
            return null;
        }

        return $user?->role === 'demo' && ! config('portal.demo') ? null : $user;
    }

    public static function requireRole(Request $request, string ...$roles): object
    {
        $user = self::account($request);
        abort_unless($user && in_array($user->role, $roles, true), 403, 'Sesi berakhir atau akses dibatasi.');

        return $user;
    }

    public function login(Request $request)
    {
        $mode = $request->validate(['mode' => 'required|in:login,staff,demo,activate,invite'])['mode'];
        if ($mode === 'demo') {
            abort_unless(config('portal.demo'), 403);
            $user = DB::table('accounts')->where('role', 'demo')->where('active', true)->firstOrFail();
        } else {
            $activating = in_array($mode, ['activate', 'invite']);
            $staff = in_array($mode, ['staff', 'invite']);
            $request->validate([
                'identifier' => 'required|string|max:200',
                'password' => $activating ? 'required|string|min:15|max:128|confirmed' : 'required|string|max:128',
                'code' => $activating ? 'required|string|max:64' : 'nullable',
            ]);
            $key = strtolower($request->identifier);
            $limit = 'signin:'.hash('sha256', $key);
            if (RateLimiter::tooManyAttempts($limit, 8)) {
                abort(429, 'Tunggu beberapa menit sebelum mencoba lagi.');
            }
            RateLimiter::hit($limit, 300);
            $user = DB::table('accounts')->where('active', true)
                ->whereIn('role', $staff ? ['admin', 'teacher', 'office'] : ['student'])
                ->where(str_contains($key, '@') ? 'email' : ($staff ? 'employee' : 'num'), $key)->first();
            $valid = false;
            if ($activating && $user?->activation && now()->lt($user->expires)
                && Hash::check($request->code, $user->activation)) {
                $valid = DB::table('accounts')->where('id', $user->id)
                    ->where('activation', $user->activation)->where('expires', '>', now())->update([
                        'activation' => null, 'expires' => null, 'password' => Hash::make($request->password),
                        'version' => ++$user->version,
                    ]) === 1;
            } elseif (! $activating && $user?->password) {
                $valid = Hash::check($request->password, $user->password);
            }
            if (! $valid) {
                throw ValidationException::withMessages(['identifier' => $activating
                    ? 'Identitas atau kode salah atau sudah kedaluwarsa.' : 'Identitas atau password salah.']);
            }
            RateLimiter::clear($limit);
            if ($staff) {
                return Access::challenge($request, $user);
            }
        }
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        $request->session()->put(['account' => $user->id, 'version' => $user->version]);

        return ['to' => $mode === 'staff' ? '/admin' : '/murid'];
    }

    public function password(Request $request)
    {
        $user = self::requireRole($request, 'student', 'teacher', 'admin', 'office');
        $request->validate(['current_password' => 'required|string|max:128', 'password' => 'required|string|min:15|max:128|confirmed|different:current_password']);
        if (! Hash::check($request->current_password, $user->password)) {
            throw ValidationException::withMessages(['current_password' => 'Password saat ini salah.']);
        }
        $changed = DB::table('accounts')->where('id', $user->id)->where('version', $user->version)
            ->update(['version' => $user->version + 1, 'password' => Hash::make($request->password), 'activation' => null, 'expires' => null]);
        abort_unless($changed, 409);
        $request->session()->regenerate();
        $request->session()->put('version', $user->version + 1);

        return ['message' => 'Password berhasil diubah.'];
    }

    public function logout(Request $request)
    {
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return ['to' => '/murid/masuk'];
    }
}

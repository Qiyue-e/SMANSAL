<?php

use App\Office\Office;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Validator;

Artisan::command('portal:prepare', function () {
    DB::statement('CREATE SCHEMA IF NOT EXISTS smansal');
    DB::statement('REVOKE ALL ON SCHEMA smansal FROM PUBLIC');
    foreach (['anon', 'authenticated'] as $role) {
        if (DB::table('pg_catalog.pg_roles')->where('rolname', $role)->exists()) {
            DB::statement("REVOKE ALL ON SCHEMA smansal FROM $role");
        }
    }
    $this->info('Skema smansal siap.');
});

Artisan::command('portal:staff {email} {--teacher}', function () {
    $email = strtolower(trim($this->argument('email')));
    $password = $this->secret('Password staf (minimal 15 karakter)');
    Validator::make(compact('email', 'password'), [
        'email' => 'required|email|max:200|unique:accounts,email',
        'password' => 'required|string|min:15|max:128',
    ])->validate();
    DB::table('accounts')->insert([
        'name' => $email, 'email' => $email, 'password' => Hash::make($password),
        'role' => $this->option('teacher') ? 'teacher' : 'admin',
    ]);
    $this->info('Akun siap digunakan di /admin.');
});

Artisan::command('portal:tick', function () {
    Office::tick();
});
Schedule::command('portal:tick')->everyThirtySeconds()->withoutOverlapping();

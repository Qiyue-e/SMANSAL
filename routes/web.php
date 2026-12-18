<?php

use App\Http\Controllers\SessionController;
use App\Http\Controllers\StaffController;
use App\Http\Controllers\StudentController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::post('/sesi', [SessionController::class, 'login'])->middleware('throttle:20,1');
Route::post('/keluar', [SessionController::class, 'logout']);
Route::post('/password', [SessionController::class, 'password'])->middleware('throttle:6,1');
Route::post('/koreksi', [StudentController::class, 'correct'])->middleware('throttle:10,1');
Route::post('/baca/{item}', [StudentController::class, 'read'])->whereNumber('item');
Route::get('/modul/{lesson}', [StudentController::class, 'download'])->whereNumber('lesson');
Route::post('/kelola/{action}', [StaffController::class, 'save'])->middleware('throttle:100,1');
Route::post('/interaksi', function (Request $request) {
    $event = $request->validate(['event'=>'required|string|alpha_dash|max:32'])['event'];
    DB::statement('INSERT INTO metrics(event,total) VALUES (?,1) ON CONFLICT(event) DO UPDATE SET total=metrics.total+1',[$event]);
    return response()->noContent();
})->middleware('throttle:30,1');

Route::get('/{path?}', function (Request $request) {
    $portal = $request->is('murid','murid/*');
    $staff = $request->is('admin','akademik');
    $rows = DB::table('revisions')->where('state','Terbit')->get(['slug','data','kind','edited'])
        ->map(function ($row) {
            $row->data = json_decode($row->data);
            return $row;
        });
    $school = $rows->firstWhere('kind','Identitas')?->data->title ?? 'SMANSAL';
    $data = compact('school');
    if ($portal || $staff) {
        $user = SessionController::account($request);
        $allowed = $user && in_array($user->role, $staff ? ['admin','teacher'] : ['student','demo'], true);
        if (!$allowed || $request->is('murid/masuk')) {
            if ($portal && !$request->is('murid/masuk')) {
                return redirect('/murid/masuk');
            }
            $data += ['screen'=>'login','demo'=>config('portal.demo'),'staff'=>$staff];
        } else {
            $data += ['screen'=>$staff ? 'staff' : 'student','name'=>$user->name,'role'=>$user->role,
                'email'=>$user->email,'today'=>now(config('portal.zone'))->toDateString(),
                'clock'=>now(config('portal.zone'))->format('H:i:s')];
            $data += $staff ? app(StaffController::class)->data($user) : app(StudentController::class)->data($user);
        }
    } else {
        $data += ['screen'=>'public','rows'=>$rows,'tour'=>is_file(public_path('tur-sekolah.glb')) && is_file(public_path('tur-sekolah.mp4'))];
    }
    return response()->view('app',compact('data'))->withHeaders([
        'Cache-Control'=>'private, no-store', 'X-Content-Type-Options'=>'nosniff',
        'Referrer-Policy'=>'same-origin','X-Frame-Options'=>'SAMEORIGIN',
    ]);
})->where('path','.*');

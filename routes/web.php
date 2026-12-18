<?php

use App\Http\Controllers\SessionController;
use App\Http\Controllers\StaffController;
use App\Http\Controllers\StudentController;
use App\Office\Access;
use App\Office\Office;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::post('/verifikasi', [Access::class, 'verify'])->middleware('throttle:10,1')->block();
Route::post('/tu/{action}', [Office::class, 'act'])->middleware('throttle:120,1');
Route::get('/berkas/{type}/{id}', [Office::class, 'download'])->whereNumber('id');
Route::get('/media/{id}', [Office::class, 'media'])->whereNumber('id');
Route::post('/sesi', [SessionController::class, 'login'])->middleware('throttle:20,1');
Route::post('/keluar', [SessionController::class, 'logout']);
Route::post('/password', [SessionController::class, 'password'])->middleware('throttle:6,1');
Route::post('/pesan/{id}', function (Request $r, int $id) {
    $o = app(Office::class)->start($r);
    $o->inbox()->where('d.id', $id)->firstOrFail();
    DB::table('deliveries')->where('id', $id)->update(['seen' => true]);

    return ['ok' => true];
});
Route::post('/koreksi', function (Request $r) {
    SessionController::requireRole($r, 'student');
    $r->merge(['kind' => $r->field, 'op' => 'open']);

    return app(Office::class)->act($r, 'ticket');
})->middleware('throttle:10,1');
Route::post('/baca/{item}', [StudentController::class, 'read'])->whereNumber('item');
Route::get('/modul/{lesson}', [StudentController::class, 'download'])->whereNumber('lesson');
Route::post('/kelola/{action}', [StaffController::class, 'save'])->middleware('throttle:100,1');
Route::post('/interaksi', function (Request $request) {
    $event = $request->validate(['event' => 'required|string|alpha_dash|max:32'])['event'];
    DB::statement('INSERT INTO metrics(event,total) VALUES (?,1) ON CONFLICT(event) DO UPDATE SET total=metrics.total+1', [$event]);

    return response()->noContent();
})->middleware('throttle:30,1');

Route::get('/{path?}', function (Request $request) {
    Office::tick();
    $office = $request->is('staf/tu', 'staf/tu/*');
    $portal = $request->is('murid', 'murid/*');
    $staff = $office || $request->is('admin', 'akademik');
    $rows = DB::table('revisions')->where('state', 'Terbit')->get(['slug', 'data', 'kind', 'edited', 'article', 'featured_from', 'featured_to'])
        ->map(function ($row) {
            $row->data = json_decode($row->data);

            return $row;
        });
    $school = $rows->firstWhere('kind', 'Identitas')?->data->title ?? 'SMANSAL';
    $data = compact('school');
    if ($portal || $staff) {
        $user = SessionController::account($request);
        $allowed = $user && in_array($user->role, $staff ? ['admin', 'office', 'teacher'] : ['student', 'demo'], true);
        if ($staff && $allowed && ($office || $user->role !== 'teacher')) {
            if (! $office) {
                return redirect('/staf/tu');
            }
            $data += app(Office::class)->start($request)->page($request->segment(3, 'dashboard'));
        } elseif (! $allowed || $request->is('murid/masuk')) {
            if ($portal && ! $request->is('murid/masuk')) {
                return redirect('/murid/masuk');
            }
            $data += ['screen' => 'login', 'demo' => config('portal.demo'), 'staff' => $staff];
        } else {
            $data += ['screen' => $staff ? 'staff' : 'student', 'name' => $user->name, 'role' => $user->role,
                'email' => $user->email, 'today' => now(config('portal.zone'))->toDateString(),
                'clock' => now(config('portal.zone'))->format('H:i:s')];
            if (! $staff && $user->role === 'student') {
                $data += app(Office::class)->start($request)->pupil();
            }
            $data += $staff ? app(StaffController::class)->data($user) : app(StudentController::class)->data($user);
        }
    } else {
        $redirect = Office::publicPage($request, $rows);
        if ($redirect) {
            return $redirect;
        }
        if ($request->is('informasi/*')) {
            $meta = $rows->firstWhere('slug', $request->segment(2))?->data ?? null;
        }
        $data += ['screen' => 'public', 'rows' => $rows, 'tour' => is_file(public_path('tur-sekolah.glb')) && is_file(public_path('tur-sekolah.mp4'))];
    }

    return response()->view('app', ['data' => $data, 'meta' => $meta ?? null])->withHeaders([
        'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        'Referrer-Policy' => 'same-origin', 'X-Frame-Options' => 'SAMEORIGIN',
    ]);
})->where('path','.*');

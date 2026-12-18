<?php

namespace App\Http\Controllers;

use App\Office\Office;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StaffController
{
    private function courses(object $user)
    {
        return DB::table('courses')->where('room', 'not like', 'DEMO-%')
            ->when($user->role === 'teacher', fn ($q) => $q->where('owner', $user->id));
    }

    public function data(object $user): array
    {
        $courses = $this->courses($user)->orderBy('name')->get();
        $members = DB::table('memberships as m')->join('accounts as a', 'a.id', 'm.student')
            ->where('a.role', 'student')->where('a.active', true);
        if ($user->role === 'teacher') {
            $members->whereExists(fn ($q) => $q->from('courses')->whereColumn('courses.room', 'm.room')
                ->whereColumn('courses.term', 'm.term')->where('owner', $user->id));
        }
        $students = $members->orderBy('a.name')->get(['a.id', 'a.name', 'a.num', 'm.term', 'm.room']);
        $lessons = DB::table('lessons')->whereIn('course', $courses->pluck('id'))->orderByDesc('day')
            ->get(['id', 'course', 'day', 'starts', 'topic', 'state', 'journal', 'module']);
        $terms = DB::table('terms')->orderByDesc('starts')->get();
        $marks = DB::table('marks')->whereIn('course', $courses->pluck('id'))->get();
        $attendance = DB::table('attendance')->whereIn('lesson', $lessons->pluck('id'))->get();
        $shared = compact('courses', 'students', 'lessons', 'terms', 'attendance', 'marks');

        return $shared;
    }

    public function save(Request $r, string $action)
    {
        $staff = SessionController::requireRole($r, 'teacher');

        return DB::transaction(function () use ($r, $action, $staff) {
            if (in_array($action, ['journal', 'finish', 'attendance', 'grade'], true)) {
                $r->validate(['course' => 'required|integer']);
                $course = $this->courses($staff)->where('id', $r->integer('course'))->first();
                abort_unless($course, 403);
                app(Office::class)->term($course->term);
                if ($action === 'journal') {
                    $data = $r->validate(['journal' => 'required|string|max:5000', 'module' => 'nullable|string|max:10000', 'file' => 'nullable|file|mimes:pdf|max:5120']);
                    $lesson = DB::table('lessons')->where('course', $course->id)->where('state', 'Terlaksana')->where('id', $r->integer('lesson'))->firstOrFail();
                    unset($data['file']);
                    if ($r->hasFile('file')) {
                        $data['attachment'] = $r->file('file')->store('modules', 'local');
                        abort_unless($data['attachment'], 500);
                    }
                    DB::table('lessons')->where('id', $lesson->id)->update($data);

                    return ['reload' => true];
                }
                if ($action !== 'grade') {
                    $r->validate(['lesson' => 'required|integer']);
                    $lesson = DB::table('lessons')->where('course', $course->id)->where('id', $r->integer('lesson'))->lockForUpdate()->firstOrFail();
                    if ($action === 'finish') {
                        abort_unless($lesson->state === 'Terjadwal', 409);
                        DB::table('lessons')->where('id', $lesson->id)->update($r->validate(['state' => 'required|in:Terlaksana,Dibatalkan']));

                        return ['reload' => true];
                    }
                    abort_unless($lesson->state === 'Terlaksana', 422, 'Sesi belum terlaksana.');
                }
                $r->validate(['student' => 'required|integer']);
                $student = $r->integer('student');
                abort_unless(DB::table('memberships')->where(['student' => $student, 'term' => $course->term, 'room' => $course->room])->when($action === 'attendance', fn ($q) => $q->where('joined', '<=', $lesson->day))->exists(), 403);
                if ($action === 'grade') {
                    DB::table('marks')->updateOrInsert(['student' => $student, 'course' => $course->id], $r->validate(['score' => 'required|numeric|between:0,100']));
                } else {
                    DB::table('attendance')->updateOrInsert(['student' => $student, 'lesson' => $lesson->id], $r->validate(['status' => 'required|in:Hadir,Izin,Sakit,Alpa']));
                }

                return ['reload' => true];
            }

            abort(403);
        });
    }
}

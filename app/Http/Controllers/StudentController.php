<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class StudentController
{
    private function courses(int $student)
    {
        $current = DB::table('memberships')->where('student', $student)->selectRaw("student,term,room,joined,'infinity'::date as until_day");
        $past = DB::table('placements')->where('student', $student)->select('student', 'term', 'room', 'joined', 'until_day');

        return DB::table('courses as c')->joinSub($current->unionAll($past), 'm', function ($join) {
            $join->on('m.term', 'c.term')->on('m.room', 'c.room');
        })->where('m.student', $student);
    }

    private function news(int $student)
    {
        return DB::table('news as n')->join('memberships as m', function ($join) {
            $join->on('m.term', 'n.term')->on('m.room', 'n.room');
        })->where('m.student', $student)->whereIn('m.term', DB::table('terms')->select('id')->where('state', '!=', 'Draf'));
    }

    public function data(object $user): array
    {
        $id = $user->id;
        $terms = DB::table('memberships as m')->join('terms as t', 't.id', 'm.term')->where('student', $id)->where('t.state', '!=', 'Draf')
            ->orderByDesc('starts')->get(['t.*', 'm.room', 'm.mentor']);
        $courses = $this->courses($id)->whereIn('c.term', $terms->pluck('id'))->distinct()->leftJoin('marks as g', function ($join) {
            $join->on('g.student', 'm.student')->on('g.course', 'c.id');
        })->orderBy('c.name')->get(['c.id', 'c.name', 'c.code', 'c.teacher', 'c.term', 'g.score']);
        $lessons = $this->courses($id)->whereIn('c.term', $terms->pluck('id'))->whereColumn('l.day', '>=', 'm.joined')->whereColumn('l.day', '<', 'm.until_day')->join('lessons as l', 'l.course', 'c.id')
            ->leftJoin('attendance as a', function ($join) {
                $join->on('a.student', 'm.student')->on('a.lesson', 'l.id');
            })->orderBy('l.day')->orderBy('l.starts')
            ->get(['l.id', 'l.course', 'l.day', 'l.starts', 'l.ends', 'l.topic', 'l.place', 'l.state', 'l.module', 'l.journal', 'a.status',
                DB::raw('l.attachment IS NOT NULL AS pdf')]);
        $news = $this->news($id)->leftJoin('reads as r', function ($join) {
            $join->on('r.item', 'n.id')->on('r.student', 'm.student');
        })->orderByDesc('n.id')->get(['n.*', 'r.item as seen']);
        $requests = DB::table('requests')->where('student', $id)->orderByDesc('id')->get();

        return compact('terms', 'courses', 'lessons', 'news', 'requests') + [
            'profile' => json_decode($user->profile), 'num' => $user->num,
        ];
    }

    public function read(Request $request, int $item)
    {
        $student = SessionController::requireRole($request, 'student', 'demo')->id;
        abort_unless($this->news($student)->where('n.id', $item)->exists(), 404);
        DB::table('reads')->insertOrIgnore(compact('student', 'item'));

        return ['ok' => true];
    }

    public function download(Request $request, int $lesson)
    {
        $user = SessionController::requireRole($request, 'student', 'demo');
        $file = $this->courses($user->id)->join('lessons as l', 'l.course', 'c.id')->whereColumn('l.day', '>=', 'm.joined')->whereColumn('l.day', '<', 'm.until_day')->whereIn('c.term', DB::table('terms')->select('id')->where('state', '!=', 'Draf'))->where('l.id', $lesson)->value('l.attachment');
        abort_unless($file && Storage::disk('local')->exists($file), 404);

        return Storage::disk('local')->download($file,'modul.pdf',['Cache-Control' => 'private, no-store']);
    }
}

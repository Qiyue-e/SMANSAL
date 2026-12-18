<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class StudentController
{
    private function courses(int $student)
    {
        return DB::table('courses as c')->join('memberships as m', function ($join) {
            $join->on('m.term','c.term')->on('m.room','c.room');
        })->where('m.student', $student);
    }

    private function news(int $student)
    {
        return DB::table('news as n')->join('memberships as m', function ($join) {
            $join->on('m.term','n.term')->on('m.room','n.room');
        })->where('m.student', $student);
    }

    public function data(object $user): array
    {
        $id = $user->id;
        $terms = DB::table('memberships as m')->join('terms as t','t.id','m.term')->where('student',$id)
            ->orderByDesc('starts')->get(['t.*','m.room','m.mentor']);
        $courses = $this->courses($id)->leftJoin('marks as g', function ($join) {
            $join->on('g.student','m.student')->on('g.course','c.id');
        })->orderBy('c.name')->get(['c.id','c.name','c.code','c.teacher','c.term','g.score']);
        $lessons = $this->courses($id)->join('lessons as l','l.course','c.id')
            ->leftJoin('attendance as a', function ($join) {
                $join->on('a.student','m.student')->on('a.lesson','l.id');
            })->orderBy('l.day')->orderBy('l.starts')
            ->get(['l.id','l.course','l.day','l.starts','l.ends','l.topic','l.place','l.state','l.module','a.status',
                DB::raw('l.attachment IS NOT NULL AS pdf')]);
        $news = $this->news($id)->leftJoin('reads as r', function ($join) {
            $join->on('r.item','n.id')->on('r.student','m.student');
        })->orderByDesc('n.id')->get(['n.*','r.item as seen']);
        $requests = DB::table('requests')->where('student', $id)->orderByDesc('id')->get();
        return compact('terms','courses','lessons','news','requests') + [
            'profile' => json_decode($user->profile), 'num' => $user->num,
        ];
    }

    public function read(Request $request, int $item)
    {
        $student = SessionController::requireRole($request, 'student','demo')->id;
        abort_unless($this->news($student)->where('n.id',$item)->exists(), 404);
        DB::table('reads')->insertOrIgnore(compact('student','item'));
        return ['ok' => true];
    }

    public function download(Request $request, int $lesson)
    {
        $user = SessionController::requireRole($request, 'student','demo');
        $file = $this->courses($user->id)->join('lessons as l','l.course','c.id')->where('l.id',$lesson)->value('l.attachment');
        abort_unless($file && Storage::disk('local')->exists($file), 404);
        return Storage::disk('local')->download($file,'modul.pdf',['Cache-Control' => 'private, no-store']);
    }

    public function correct(Request $request)
    {
        $student = SessionController::requireRole($request, 'student')->id;
        $data = $request->validate([
            'field' => 'required|in:address,city,contact,attendance',
            'reason' => 'required|string|max:500', 'proposed' => 'required|string|max:255',
        ]);
        if ($data['field'] === 'attendance') {
            $request->validate(['lesson' => 'required|integer','proposed' => 'in:Hadir,Izin,Sakit,Alpa']);
            $data['lesson'] = $request->integer('lesson');
            abort_unless($this->courses($student)->join('lessons as l','l.course','c.id')
                ->where('l.id',$data['lesson'])->where('l.state','Terlaksana')->exists(), 403);
        }
        abort_unless(DB::table('requests')->insertOrIgnore($data + compact('student')), 409, 'Pengajuan masih diproses.');
        return ['reload' => true];
    }
}

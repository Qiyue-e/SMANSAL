<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Str;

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
        $members = DB::table('memberships as m')->join('accounts as a','a.id','m.student')
            ->where('a.role','student')->where('a.active',true);
        if ($user->role === 'teacher') {
            $members->whereExists(fn ($q) => $q->from('courses')->whereColumn('courses.room','m.room')
                ->whereColumn('courses.term','m.term')->where('owner',$user->id));
        }
        $students = $members->orderBy('a.name')->get(['a.id','a.name','a.num','m.term','m.room']);
        $lessons = DB::table('lessons')->whereIn('course',$courses->pluck('id'))->orderByDesc('day')
            ->get(['id','course','day','starts','topic','state']);
        $terms = DB::table('terms')->orderByDesc('starts')->get();
        $marks = DB::table('marks')->whereIn('course',$courses->pluck('id'))->get();
        $attendance = DB::table('attendance')->whereIn('lesson',$lessons->pluck('id'))->get();
        $shared = compact('courses','students','lessons','terms','attendance','marks');
        if ($user->role !== 'admin') {
            return $shared;
        }
        return $shared + [
            'people' => DB::table('accounts')->where('role','student')->orderBy('name')->get(['id','name','num','active']),
            'teachers' => DB::table('accounts')->where('role','teacher')->where('active',true)->get(['id','email']),
            'requests' => DB::table('requests')->whereNull('answer')->get(),
            'revisions' => DB::table('revisions')->orderByDesc('id')->get()->map(function ($row) {
                $row->data = json_decode($row->data);
                return $row;
            }),
        ];
    }

    public function save(Request $r, string $action)
    {
        $staff = SessionController::requireRole($r, 'admin','teacher');
        return DB::transaction(function () use ($r,$action,$staff) {
            if (in_array($action, ['lesson','finish','attendance','grade'], true)) {
                $r->validate(['course' => 'required|integer']);
                $course = $this->courses($staff)->where('id',$r->integer('course'))->first();
                abort_unless($course,403);
                if ($action === 'lesson') {
                    $data = $r->validate([
                        'day' => 'required|date_format:Y-m-d','starts' => 'required|date_format:H:i',
                        'ends' => 'required|date_format:H:i|after:starts','place' => 'required|string|max:100',
                        'topic' => 'required|string|max:255','module' => 'nullable|string|max:10000',
                        'file' => 'nullable|file|mimes:pdf|max:5120',
                    ]);
                    unset($data['file']);
                    if ($r->hasFile('file')) {
                        $data['attachment'] = $r->file('file')->store('modules','local');
                        abort_unless($data['attachment'],500);
                    }
                    DB::table('lessons')->insert($data + ['course' => $course->id, 'state' => 'Terjadwal']);
                    return ['reload' => true];
                }
                if ($action !== 'grade') {
                    $r->validate(['lesson' => 'required|integer']);
                    $lesson = DB::table('lessons')->where('course',$course->id)->where('id',$r->integer('lesson'))->lockForUpdate()->firstOrFail();
                    if ($action === 'finish') {
                        abort_unless($lesson->state === 'Terjadwal',409);
                        DB::table('lessons')->where('id',$lesson->id)->update($r->validate(['state'=>'required|in:Terlaksana,Dibatalkan']));
                        return ['reload' => true];
                    }
                    abort_unless($lesson->state === 'Terlaksana',422,'Sesi belum terlaksana.');
                }
                $r->validate(['student' => 'required|integer']);
                $student = $r->integer('student');
                abort_unless(DB::table('memberships')->where(['student'=>$student,'term'=>$course->term,'room'=>$course->room])->exists(),403);
                if ($action === 'grade') {
                    DB::table('marks')->updateOrInsert(['student'=>$student,'course'=>$course->id], $r->validate(['score'=>'required|numeric|between:0,100']));
                } else {
                    DB::table('attendance')->updateOrInsert(['student'=>$student,'lesson'=>$lesson->id], $r->validate(['status'=>'required|in:Hadir,Izin,Sakit,Alpa']));
                }
                return ['reload'=>true];
            }

            abort_unless($staff->role === 'admin',403);
            $room = ['term'=>'required|integer|exists:terms,id','room'=>'required|string|max:40|not_regex:/^DEMO-/i'];
            $student = ['student'=>'required|integer|exists:accounts,id,role,student'];
            switch ($action) {
                case 'term':
                    DB::table('terms')->insert($r->validate([
                        'label'=>'required|string|max:100|unique:terms','starts'=>'required|date_format:Y-m-d|unique:terms',
                    ]));
                    break;
                case 'student':
                    $r->merge(['email'=>strtolower($r->string('email'))]);
                    $info = $r->validate([
                        'num'=>'required|digits_between:4,24|unique:accounts',
                        'email'=>'required|email|max:200|unique:accounts',
                        'name'=>'required|string|max:150',
                    ]);
                    $id = DB::table('accounts')->insertGetId($info + ['role'=>'student']);
                    $r->merge(['student'=>$id]);
                    // Pendaftaran pertama juga membuat keanggotaan kelas.
                case 'enroll':
                    $data = $r->validate($room + $student + ['mentor'=>'required|string|max:150']);
                    abort_if(DB::table('memberships')->where(['term'=>$data['term'],'student'=>$data['student']])->exists(),409,'Murid sudah terdaftar pada semester ini.');
                    DB::table('memberships')->insert($data);
                    break;
                case 'switch':
                    $r->validate($student);
                    DB::table('accounts')->where('id',$r->integer('student'))->update([
                        'version'=>DB::raw('version + 1'), 'active'=>DB::raw('NOT active'), 'activation'=>null,
                    ]);
                    break;
                case 'code':
                    $r->validate($student);
                    $code = Str::random(16);
                    $changed = DB::table('accounts')->where('id',$r->integer('student'))->where('active',true)
                        ->update(['activation'=>Hash::make($code),'expires'=>now()->addMinutes(15)]);
                    abort_unless($changed,409,'Akun tidak aktif.');
                    return ['message'=>"Kode sekali pakai $code berlaku selama 15 menit. Berikan secara privat kepada murid terverifikasi."];
                case 'course':
                    $data = $r->validate($room + [
                        'code'=>'required|string|max:32','name'=>'required|string|max:150',
                        'teacher'=>'required|string|max:150','owner'=>'nullable|integer|exists:accounts,id,role,teacher',
                    ]);
                    DB::table('courses')->insert($data);
                    break;
                case 'news':
                    DB::table('news')->insert($r->validate($room + ['title'=>'required|string|max:180','body'=>'required|string|max:5000']));
                    break;
                case 'review':
                    $r->validate(['id'=>'required|integer','answer'=>'required|string|max:500','decision'=>'required|in:accept,reject']);
                    $change = DB::table('requests')->where('id',$r->integer('id'))->whereNull('answer')->lockForUpdate()->firstOrFail();
                    if ($r->decision === 'accept') {
                        if ($change->field === 'attendance') {
                            DB::table('attendance')->updateOrInsert(['lesson'=>$change->lesson,'student'=>$change->student],['status'=>$change->proposed]);
                        } else {
                            DB::table('accounts')->where('id',$change->student)->update(['profile->'.$change->field=>$change->proposed]);
                        }
                    }
                    DB::table('requests')->where('id',$change->id)->update(['answer'=>($r->decision === 'accept' ? 'Disetujui. ' : 'Ditolak. ').$r->answer]);
                    break;
                case 'draft':
                    $data = $r->validate([
                        'slug'=>'required|regex:/^[a-z0-9-]{1,90}$/','kind'=>'required|in:Identitas,Berita,Agenda,Pengumuman,Program,Penerimaan',
                        'data'=>'required|array|max:45','data.*'=>'nullable|string|max:10000','data.title'=>'required|string|max:200',
                        'data.map'=>'nullable|url:https','data.channel'=>'nullable|url:https',
                        'data.zone'=>'required_if:kind,Identitas|in:Asia/Jakarta,Asia/Makassar,Asia/Jayapura',
                        'data.nav'=>'required_if:kind,Identitas|string','data.intro'=>'required_if:kind,Identitas|string',
                        'data.start'=>'required_if:kind,Agenda,Penerimaan|nullable|date_format:Y-m-d\\TH:i',
                        'data.end'=>'required_if:kind,Agenda,Penerimaan|nullable|date_format:Y-m-d\\TH:i',
                        'data.date'=>'required_if:kind,Berita,Pengumuman|nullable|date',
                    ]);
                    abort_if(($r->kind === 'Identitas') !== ($r->slug === 'sekolah'),422);
                    abort_if(DB::table('revisions')->where('slug',$r->slug)->where('kind','!=',$r->kind)->exists(),409);
                    if ($r->kind === 'Identitas' && count(explode("\n", $data['data']['nav'])) !== 6) {
                        throw ValidationException::withMessages(['data.nav' => 'Masukkan enam nama menu, masing-masing satu baris.']);
                    }
                    $data['data'] = json_encode(array_map(fn ($s) => $s ?? '', $data['data']));
                    DB::table('revisions')->insert($data + ['author'=>$staff->id, 'edited'=>now()->getTimestampMs()]);
                    break;
                case 'publish':
                    $r->validate(['id'=>'required|integer']);
                    $draft = DB::table('revisions')->where('id',$r->integer('id'))->where('state','Draf')->lockForUpdate()->firstOrFail();
                    DB::table('revisions')->where('slug',$draft->slug)->where('state','Terbit')->update(['state'=>'Arsip']);
                    DB::table('revisions')->where('id',$draft->id)->update(['state'=>'Terbit']);
                    break;
                default:
                    abort(404);
            }
            return ['reload'=>true];
        });
    }
}

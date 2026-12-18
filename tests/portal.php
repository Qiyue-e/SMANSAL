<?php
// Run with a dedicated local test database. All data changes are rolled back.
use App\Http\Controllers\{SessionController, StaffController, StudentController};
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{DB, Hash};
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (!$app->environment('local', 'testing') || !in_array(config('database.connections.pgsql.host'), ['localhost','127.0.0.1','::1'])) {
    throw new RuntimeException('Gunakan PostgreSQL lokal yang khusus untuk pengujian.');
}
config(['hashing.bcrypt.rounds'=>4,'cache.default'=>'array','session.driver'=>'array']);
function check(bool $valid, string $label): void {
    if (!$valid) throw new RuntimeException($label);
    echo "OK $label\n";
}
function input(?int $id, array $fields = []): Request {
    $r = Request::create('/', 'POST', $fields);
    $r->setLaravelSession(app('session')->driver());
    $r->session()->flush();
    if ($id) {
        $r->session()->put(['account'=>$id,'version'=>DB::table('accounts')->find($id)->version]);
    }
    return $r;
}
function denied(callable $fn, string $label): void {
    try {
        $fn();
    } catch (HttpException $e) {
        check(in_array($e->getStatusCode(),[403,404]),$label);
        return;
    }
    throw new RuntimeException($label);
}
DB::beginTransaction();
try {
    $staff = new StaffController;
    $auth = new SessionController;
    $portal = new StudentController;
    $account = fn($role) => DB::table('accounts')->insertGetId([
        'name'=>$role,'role'=>$role,'email'=>bin2hex(random_bytes(8)).'@example.org'
    ]);
    $admin=$account('admin');
    $teacher=$account('teacher');
    $other=$account('teacher');
    $term=DB::table('terms')->insertGetId(['label'=>'Uji akses','starts'=>'2090-01-01']);
    $room=['room'=>'TEST-A','term'=>$term];
    $save=fn($id,$action,$params)=>$staff->save(input($id,$params),$action);
    $num=(string)random_int(1000000,9999999);
    $save($admin,'student',$room+['name'=>'Siswa uji','num'=>$num,'email'=>"$num@example.org",'mentor'=>'Guru']);
    $id=DB::table('accounts')->where('num',$num)->value('id');
    $response=$save($admin,'code',['student'=>$id]);
    preg_match('/pakai (\w+) berlaku/',$response['message'],$matches);
    $password=bin2hex(random_bytes(16));
    $fields=['mode'=>'activate','identifier'=>$num,'code'=>$matches[1],'password'=>$password,'password_confirmation'=>$password];
    $r=input(null,$fields);
    check($auth->login($r)['to']==='/murid' && SessionController::account($r)->id===$id,'Aktivasi murid');
    $failed=false;
    try { $auth->login(input(null,$fields)); } catch (ValidationException $e) { $failed=true; }
    check($failed,'Kode hanya bisa dipakai satu kali');
    $r=input(null,['mode'=>'login','identifier'=>"$num@example.org",'password'=>$password]);
    check($auth->login($r)['to']==='/murid','Masuk dengan email');
    $save($admin,'course',$room+['code'=>'MAT','name'=>'Matematika','teacher'=>'Guru','owner'=>$teacher]);
    $course=DB::table('courses')->where('owner',$teacher)->value('id');
    $grade=['course'=>$course,'student'=>$id,'score'=>'87.5'];
    denied(fn()=>$save($id,'grade',$grade),'Murid tidak dapat menulis nilai');
    denied(fn()=>$save($other,'grade',$grade),'Guru lain tidak dapat menulis nilai');
    denied(fn()=>$save($teacher,'code',['student'=>$id]),'Guru tidak dapat menerbitkan kode');
    $save($teacher,'grade',$grade);
    $save($teacher,'lesson',['course'=>$course,'starts'=>'08:00','ends'=>'09:00','topic'=>'Pecahan','place'=>'A','day'=>'2090-01-02']);
    $lesson=DB::table('lessons')->where('course',$course)->value('id');
    $save($teacher,'finish',compact('course','lesson')+['state'=>'Terlaksana']);
    $save($teacher,'attendance',compact('course','lesson')+['student'=>$id,'status'=>'Izin']);
    $student=$portal->data(DB::table('accounts')->find($id));
    check($student['courses']->first()->score==87.5 && $student['lessons']->first()->status==='Izin','Nilai dan presensi kelas sendiri');
    $outside=$account('student');
    check($portal->data(DB::table('accounts')->find($outside))['courses']->isEmpty(),'Isolasi data antarkelas');
    $same=$account('student');
    DB::table('memberships')->insert($room+['student'=>$same,'mentor'=>'Guru']);
    $classmate=$portal->data(DB::table('accounts')->find($same));
    check($classmate['courses']->first()->score===null && $classmate['lessons']->first()->status===null,'Isolasi nilai dan presensi teman sekelas');
    $save($admin,'news',$room+['title'=>'Info','body'=>'Kegiatan hari Jumat']);
    $item=DB::table('news')->where('term',$term)->value('id');
    denied(fn()=>$portal->read(input($outside),$item),'Pengumuman kelas dibatasi');
    $portal->read(input($id),$item);
    $portal->correct(input($id,['field'=>'attendance','proposed'=>'Hadir','lesson'=>$lesson,'reason'=>'Sudah hadir']));
    $ticket=DB::table('requests')->where('student',$id)->value('id');
    $save($admin,'review',['id'=>$ticket,'decision'=>'accept','answer'=>'Diverifikasi']);
    check(DB::table('attendance')->where('lesson',$lesson)->value('status')==='Hadir','Koreksi presensi');
    $save($admin,'draft',['slug'=>'uji-konten','kind'=>'Berita','data'=>['title'=>'Kabar','date'=>'2090-01-01','body'=>'Berita contoh']]);
    $draft=DB::table('revisions')->where('slug','uji-konten')->first();
    $save($admin,'publish',['id'=>$draft->id]);
    check(DB::table('revisions')->find($draft->id)->state==='Terbit','Penerbitan konten');
    $next=bin2hex(random_bytes(16));
    $auth->password(input($id,['current_password'=>$password,'password'=>$next,'password_confirmation'=>$next]));
    check(Hash::check($next,DB::table('accounts')->find($id)->password),'Penggantian password');
    $save($admin,'switch',['student'=>$id]);
    check(SessionController::account(input($id))===null,'Akun nonaktif');
} finally {
    DB::rollBack();
}

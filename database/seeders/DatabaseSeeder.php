<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            foreach (json_decode(file_get_contents(__DIR__.'/school.json'), true, flags: JSON_THROW_ON_ERROR) as [$slug, $kind, $data]) {
                if (! DB::table('aliases')->where('slug', $slug)->exists() && ! DB::table('revisions')->where('slug', $slug)->exists()) {
                    DB::table('revisions')->insert([
                        'slug' => $slug, 'kind' => $kind, 'data' => json_encode($data),
                        'state' => 'Terbit', 'edited' => now()->getTimestampMs(),
                    ]);
                }
            }
            DB::statement("INSERT INTO aliases(slug,article) SELECT slug,article FROM revisions WHERE state='Terbit' ON CONFLICT DO NOTHING");
            if (! config('portal.demo') || DB::table('accounts')->where('role', 'demo')->exists()) {
                return;
            }
            $id = DB::table('accounts')->insertGetId([
                'name' => 'Nara Putri', 'email' => 'demo@smansal.example', 'num' => 'DEMO001',
                'role' => 'demo', 'profile' => json_encode(['city' => 'Serang', 'address' => 'Serang, Banten']),
            ]);
            $today = now(config('portal.zone'))->startOfDay();
            $start = $today->copy()->month($today->month > 6 ? 7 : 1)->startOfMonth();
            $items = [
                ['MAT', 'Matematika', 'Aulia Rahma', 'Fungsi kuadrat', 'Tentukan titik puncak grafik y = x² − 6x + 5.'],
                ['IND', 'Bahasa Indonesia', 'Dewi Lestari', 'Teks argumentasi', 'Tulis dua argumen tentang pengurangan plastik.'],
                ['BIO', 'Biologi', 'Adi Pranata', 'Struktur sel', 'Gambarkan sel tumbuhan beserta tiga organelnya.'],
                ['ING', 'Bahasa Inggris', 'Intan Wulan', 'Descriptive text', 'Describe your school library in five sentences.'],
                ['FIS', 'Fisika', 'Bayu Nugraha', 'Gerak lurus', 'Hitung kecepatan rata-rata perjalanan 5 km selama 30 menit.'],
                ['SEJ', 'Sejarah', 'Ayu Pratiwi', 'Sumber sejarah', 'Jelaskan perbedaan arsip dan buku sejarah.'],
            ];
            foreach ([2, 1, 0] as $past) {
                $date = $start->copy()->subMonths(6 * $past);
                $year = $date->year - ($date->month === 1 ? 1 : 0);
                $label = $year.'/'.($year + 1).($date->month === 1 ? ' Genap' : ' Gasal');
                $term = DB::table('terms')->where('starts', $date->toDateString())->value('id')
                    ?? DB::table('terms')->insertGetId(['label' => $label, 'starts' => $date->toDateString(), 'state' => $past || DB::table('terms')->where('state', 'Aktif')->exists() ? 'Selesai' : 'Aktif']);
                $room = $past ? 'DEMO-X' : 'DEMO-XI';
                DB::table('memberships')->insert(['student' => $id, 'term' => $term, 'room' => $room, 'mentor' => 'Rina Puspita']);
                foreach ($items as $i => [$code, $name, $teacher, $topic, $module]) {
                    $course = DB::table('courses')->insertGetId(compact('term', 'room', 'code', 'name', 'teacher'));
                    if ($past || $i < 2) {
                        DB::table('marks')->insert(['student' => $id, 'course' => $course, 'score' => 92 - $past * 3 + ($i % 4)]);
                    }
                    $week = ($past ? $date->copy()->addMonth() : $today->copy())->startOfWeek();
                    foreach (range(-2, 3) as $w) {
                        $day = $week->copy()->addWeeks($w)->addDays($i % 5);
                        $done = $day->lt($today);
                        $starts = $i < 5 ? '07:00' : '09:00';
                        $ends = $i < 5 ? '08:30' : '10:30';
                        $lesson = DB::table('lessons')->insertGetId([
                            ...compact('course', 'topic', 'module', 'starts', 'ends'), 'day' => $day->toDateString(),
                            'place' => 'Ruang '.$room, 'state' => $done ? 'Terlaksana' : 'Terjadwal',
                        ]);
                        if ($done) {
                            DB::table('attendance')->insert(['student' => $id, 'lesson' => $lesson, 'status' => $w === -2 && $i === 2 ? 'Izin' : 'Hadir']);
                        }
                    }
                }
                DB::table('news')->insert([
                    'term' => $term, 'room' => $room, 'title' => 'Jadwal kelas sudah tersedia',
                    'body' => 'Buka Jadwal Kelas untuk melihat ruang, jam pelajaran, dan materi minggu ini.',
                ]);
            }
        });
    }
}

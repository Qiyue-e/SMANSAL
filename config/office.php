<?php

return [
    'domain' => env('STUDENT_DOMAIN', 'students.smansal.co.id'),
    'digits' => (int) env('STUDENT_DIGITS', 10),
    'alumni' => (bool) env('ALUMNI_LOGIN', false),
    'sla' => (int) env('SERVICE_DAYS', 1),
    'format' => env('LETTER_FORMAT', '{n}/TU/{type}/{year}'),
    'retention' => (int) env('REVIEW_YEARS', 5),
    'media_kb' => (int) env('PUBLIC_MEDIA_KB', 20480),
    'attachment_kb' => (int) env('PRIVATE_FILE_KB', 5120),
    'letters' => ['SKA' => 'Keterangan aktif sekolah', 'SKP' => 'Keterangan pernah bersekolah', 'PIN' => 'Pengantar pindah sekolah', 'SKL' => 'Keterangan lulus', 'UMUM' => 'Surat keluar umum'],
    'duties' => ['siswa' => 'TU Kesiswaan', 'akademik' => 'TU Akademik', 'surat' => 'TU Persuratan', 'kepala' => 'Kepala TU', 'pengesah' => 'Pengesah surat', 'editor' => 'Editor konten', 'redaksi' => 'Peninjau konten', 'nilai' => 'Pengesah semester'],
];

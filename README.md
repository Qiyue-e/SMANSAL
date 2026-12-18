# SMANSAL

Website sekolah dan Portal Murid dalam satu aplikasi. Laravel 12 menangani sesi, otorisasi, validasi dan akses PostgreSQL di Supabase. React 19 dan Vite menampilkan halaman publik, login satu kolom di tengah layar, dasbor murid dan ruang staf. Nama SMA Cakrawala serta seluruh konten awal adalah contoh.

| Alamat | Fungsi |
| --- | --- |
| `/` | Profil, program, berita, agenda, penerimaan, pencarian dan kontak |
| `/murid/masuk` | Masuk, aktivasi, pemulihan dengan kode sekali pakai, demo opsional |
| `/murid` | Jadwal, materi, presensi, hasil studi, transkrip, profil dan notifikasi |
| `/admin` | Masuk staf, aktivasi undangan dan OTP |
| `/akademik` | Jurnal, presensi dan nilai oleh guru pengampu |
| `/staf/tu` | Dashboard, layanan, data siswa, jadwal, persuratan, laporan dan penugasan sesuai mandat |
| `/staf/tu/konten` | Editor dan peninjau berita, agenda dan pengumuman publik |
| `/murid/layanan` | Permohonan, kelengkapan, registrasi, koreksi dan unduhan pribadi |

## Instalasi

Siapkan PHP 8.3 atau 8.4 dengan ekstensi Laravel, termasuk pdo_pgsql, mbstring, fileinfo, XML dan cURL. Gunakan Composer 2, Node.js 22.12+ atau 24, dan npm. Arahkan web server ke folder `public`.

```sh
git clone https://github.com/Qiyue-e/SMANSAL.git
cd SMANSAL
cp .env.example .env
composer install
php artisan key:generate
npm ci
npm run build
```

Di PowerShell, gunakan `Copy-Item .env.example .env` untuk menyalin konfigurasi. Buat kunci aplikasi sekali saat pemasangan awal.

## Hubungkan Supabase

1. Pilih proyek pengembangan Supabase. Buka **Connect → Session pooler**. Salin host dan nama pengguna persis seperti yang ditampilkan. Pilih koneksi sesi karena aplikasi mengatur zona waktu dan skema pada koneksi PostgreSQL.
2. Di `.env`, atur `DB_HOST`, `DB_PORT` (biasanya 5432), `DB_DATABASE` (biasanya postgres), `DB_USERNAME` dan `DB_PASSWORD` sesuai proyek. Isi password database mentah dalam tanda kutip jika mengandung karakter khusus. Pertahankan `DB_SSLMODE=require` atau gunakan `verify-full` dengan `DB_SSLROOTCERT` yang sesuai. Jangan memasukkan rahasia ke Git atau variabel VITE.
3. Gunakan database baru atau cadangkan terlebih dahulu. Pastikan skema `smansal` khusus aplikasi ini. Akun migrasi perlu izin membuat skema dan tabel. Perintah persiapan mencabut akses skema dari PUBLIC, anon dan authenticated. Pertahankan skema ini di luar daftar skema yang diekspos Data API. React berkomunikasi dengan Laravel melalui origin yang sama. Autentikasi menggunakan sesi Laravel, tanpa kunci API Supabase di browser.
4. Untuk uji coba dengan murid fiktif, ubah `PORTAL_DEMO=true` sebelum seeding. Pada produksi, biarkan `false`. Jalankan perintah berikut dari direktori proyek.

```sh
php artisan portal:prepare
php artisan migrate --seed
php artisan serve
```

Buka [website lokal](http://127.0.0.1:8000) dan [Portal Murid](http://127.0.0.1:8000/murid/masuk). Klik **Coba akun demo** bila demo diaktifkan. Untuk mengaktifkannya setelah pemasangan, ubah konfigurasi lalu jalankan `php artisan config:clear` dan `php artisan db:seed`. Jalankan `npm run dev` di terminal kedua selama menyunting React.

Alternatif pengujian lokal memakai PostgreSQL dengan database khusus yang sudah dibuat. Gunakan `DB_HOST=127.0.0.1`, port, database dan akun lokal. Jika PostgreSQL lokal tidak menyediakan TLS, gunakan `DB_SSLMODE=disable` hanya pada mesin pengembangan.

- [Panduan Laravel dengan Supabase](https://supabase.com/docs/guides/getting-started/quickstarts/laravel)
- [Pilihan koneksi PostgreSQL](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Alur staf dan murid

Buat akun melalui terminal server. Ganti alamat contoh dengan alamat staf sekolah. Password diminta melalui input tersembunyi, minimal 15 karakter.

```sh
php artisan portal:staff admin@example.org
php artisan portal:staff guru@example.org --teacher
```

Atur `APP_URL` dan seluruh variabel `MAIL_*` untuk SMTP sekolah sebelum masuk. Gunakan SMTP penampung lokal saat pengembangan. Aplikasi menolak pengiriman lewat log dan array di luar pengujian. Jangan gunakan email siswa atau staf sungguhan di lingkungan uji.

1. Masuk di `/admin` dengan email atau ID pegawai dan kode enam digit dari email. Admin sistem mengundang staf dan guru melalui **Penugasan**. Beri mandat, tanggal, dasar penugasan dan cakupan seperti `X-1,X-2` atau `*`. Untuk pengesah surat masukkan kode yang diizinkan dari `SKA,SKP,PIN,SKL,UMUM`. Pilih peran aktif lewat menu profil.
2. TU Akademik membuat semester, rombel, pengampu, kalender libur dan jadwal. Aktifkan semester agar murid dapat melihatnya. Pengampu mengisi jurnal, presensi dan nilai. Pengesahan semester memerlukan mandat tersendiri.
3. TU Kesiswaan memasukkan murid atau mengimpor templat Excel atau CSV. Simpan nomor sebagai teks. Periksa pratinjau dan ajukan ke Kepala TU dari akun berbeda. Setelah persetujuan dan tanggal efektif, verifikasi kontak lalu kirim undangan. Tautan berlaku 15 menit, sekali pakai. Tidak ada password bawaan.
4. Di Layanan TU, murid memilih layanan dan mengirim kelengkapan. Persuratan memeriksa data dan mengajukan draf. Pengesah terpisah mengalokasikan nomor saat menyetujui. Petugas mengunggah PDF yang sudah ditandatangani atau mencatat penyerahan fisik. Tanda tangan dilakukan di luar sistem.
5. Editor membuat draf, melengkapi metadata dan mengajukan tinjauan. Peninjau lain menjadwalkan atau menerbitkan revisi. URL lama mengikuti artikel yang berganti alamat. Berkas siswa disimpan terpisah dari media berita.
6. Jalankan `php artisan schedule:work` sebagai proses terpantau atau jalankan `php artisan schedule:run` setiap menit melalui cron. Tugas `portal:tick` berjalan setiap 30 detik untuk penayangan, perubahan bertanggal, percobaan pengiriman ulang dan eskalasi tiket. Gunakan cache bersama yang mendukung penguncian dan penyimpanan privat bersama bila server lebih dari satu.

## Pembaruan instalasi lama

Cadangkan database dan penyimpanan privat. Uji pemulihan pada salinan terpisah. Cocokkan jumlah akun, penempatan, nomor register, tautan dokumen dan akses lintas peran. Siapkan SMTP sebelum migrasi karena semua staf memerlukan OTP. Jalankan `composer install`, `npm ci`, `npm run build`, `php artisan migrate --force` dan mulai ulang scheduler. Jangan menjalankan seeder demo pada produksi. Verifikasi semester aktif dan mandat baru. Tinjau permohonan lama di tabel requests sebelum peralihan karena antrean baru memakai tickets.

Konfirmasikan konfigurasi sekolah pada `.env.example` dan `config/office.php`. Nilai awal memakai nomor 10 digit, domain students.smansal.co.id, zona Asia/Jakarta, satu hari kerja Senin sampai Jumat di luar hari libur, register tahunan dan tinjauan arsip keluar setelah lima tahun. Retensi menandai berkas untuk diperiksa tanpa penghapusan otomatis. Sesuaikan templat awal dengan kop, penandatangan dan aturan resmi sekolah.

## Pengujian

```sh
npm test
npm run build
composer test
python3 tests/smoke.py 8000
```

`composer test` memerlukan PostgreSQL lokal khusus uji yang telah dimigrasikan. Pengujian menggunakan transaksi yang dibatalkan di akhir. Uji HTTP memerlukan Python 3 dan server lokal dengan data demo aktif. Gunakan `TU_BENCH=1 php tests/portal.php` untuk mengukur pembacaan dan filter direktori dengan tambahan 5.000 akun sementara. Pengukuran tersebut hanya mencakup PHP dan PostgreSQL lokal.

Pengujian mencakup aspek dari TU01 sampai TU28. Klaim ganda, persetujuan berulang dan konflik revisi disimulasikan berurutan. Pengujian surat menyimulasikan berkas tidak tersedia. Uji media menggunakan data tiruan. Sebelum peluncuran, uji pengguna serentak di dua browser, tampilan ponsel, pemutaran video bertakarir, ekspor XLSX dan cetak PDF melalui browser, kegagalan jaringan, SMTP, waktu publikasi nyata, pemulihan cadangan harian dan latensi dari perangkat sekolah.

## Tur 3D opsional

Beranda menggunakan poster statis sampai model dan video selesai dibuat. Generator menggunakan Bash, Python 3 dengan NumPy, SciPy dan Pillow, g++ dengan OpenMP serta FFmpeg dengan libx264. Jalankan dari direktori proyek pada Linux atau WSL.

```sh
bash tools/tour/build.sh
```

Sertakan hasil `public/tur-sekolah.glb` dan `public/tur-sekolah.mp4` saat deployment untuk mengaktifkan tombol tur. Kedua file hasil render diabaikan Git.

## Sebelum produksi

- Gunakan HTTPS, `APP_ENV=production`, `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, `PORTAL_DEMO=false`, dan `APP_URL` yang benar. Gunakan akun database aplikasi dengan izin terbatas setelah migrasi.
- Siapkan penyimpanan persisten untuk `storage` dan izin tulis untuk `bootstrap/cache`. Modul PDF disimpan privat di server Laravel. Sesuaikan upload_max_filesize dan post_max_size serta batas proksi untuk lampiran 5 MB dan media 20 MB. Siapkan cadangan database dan modul secara terpisah.
- Tinjau dan ganti data contoh sebelum peluncuran. Versi ini tidak mengimpor akun, data atau unggahan dari situs lama. Konten profil, program dan penerimaan awal berasal dari database/seeders/school.json. Pengelolaan redaksi difokuskan pada berita, agenda dan pengumuman.
- Lisensi font, ikon dan animasi ada di `public/OFL.txt`, `public/lucide-license.txt` dan `public/motion-license.txt`.

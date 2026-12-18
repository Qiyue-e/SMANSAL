# SMANSAL

Website sekolah dan Portal Murid dalam satu aplikasi. Laravel 12 menangani sesi, otorisasi, validasi dan akses PostgreSQL di Supabase. React 19 dan Vite menampilkan halaman publik, login satu kolom di tengah layar, dasbor murid dan ruang staf. Nama SMA Cakrawala serta seluruh konten awal adalah contoh.

| Alamat | Fungsi |
| --- | --- |
| `/` | Profil, program, berita, agenda, penerimaan, pencarian dan kontak |
| `/murid/masuk` | Masuk, aktivasi, pemulihan dengan kode sekali pakai, demo opsional |
| `/murid` | Jadwal, materi, presensi, hasil studi, transkrip, profil dan notifikasi |
| `/admin` dan `/akademik` | Kelola kelas, pertemuan, nilai dan presensi. Admin juga mengelola murid, koreksi dan konten |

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

1. Masuk sebagai admin di `/admin`. Di **Murid**, buat semester dan daftarkan siswa menggunakan nomor serta email unik. Untuk semester berikutnya gunakan pendaftaran ulang. Nama kelas berawalan DEMO- dicadangkan.
2. Setelah memverifikasi identitas murid, pilih **Buat kode**. Sampaikan kode secara pribadi. Murid memakai nomor atau email, kode dan password baru melalui **Aktivasi akun** atau **Lupa Password?**. Kode sekali pakai berlaku 15 menit. Tidak ada password bawaan atau pengiriman email otomatis.
3. Di **Akademik**, buat mata pelajaran dengan semester dan nama kelas yang sama. Pilih akun guru pengampu. Guru dapat membuat pertemuan, menyertakan materi, menandai sesi terlaksana, dan memasukkan presensi serta nilai. Nilai lengkap tiap semester muncul di transkrip yang dapat dicetak ke PDF.
4. Admin meninjau koreksi pada tab **Koreksi** dan memperbarui halaman publik melalui **Konten**. Buka entri, simpan revisi sebagai draf, periksa lagi dan terbitkan. Konten berstatus arsip tetap tersedia sebagai sumber revisi.

## Pengujian

```sh
npm test
npm run build
composer test
python3 tests/smoke.py 8000
```

`composer test` memerlukan PostgreSQL lokal khusus uji yang telah dimigrasikan. Pengujian menggunakan transaksi yang dibatalkan di akhir. Uji HTTP memerlukan Python 3 dan server lokal dengan data demo aktif. Periksa juga tampilan layar kecil, akses guru, dan konfigurasi HTTPS di lingkungan tujuan.

## Tur 3D opsional

Beranda menggunakan poster statis sampai model dan video selesai dibuat. Generator menggunakan Bash, Python 3 dengan NumPy, SciPy dan Pillow, g++ dengan OpenMP serta FFmpeg dengan libx264. Jalankan dari direktori proyek pada Linux atau WSL.

```sh
bash tools/tour/build.sh
```

Sertakan hasil `public/tur-sekolah.glb` dan `public/tur-sekolah.mp4` saat deployment untuk mengaktifkan tombol tur. Kedua file hasil render diabaikan Git.

## Sebelum produksi

- Gunakan HTTPS, `APP_ENV=production`, `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, `PORTAL_DEMO=false`, dan `APP_URL` yang benar. Gunakan akun database aplikasi dengan izin terbatas setelah migrasi.
- Siapkan penyimpanan persisten untuk `storage` dan izin tulis untuk `bootstrap/cache`. Modul PDF disimpan privat di server Laravel. Sesuaikan batas unggah PHP untuk file 5 MB. Siapkan cadangan database dan modul secara terpisah.
- Tinjau dan ganti data contoh sebelum peluncuran. Versi ini tidak mengimpor akun, data atau unggahan dari situs lama. Publikasi konten dilakukan secara manual oleh admin. Pengelolaan media publik menggunakan berkas di folder public.
- Lisensi font, ikon dan animasi ada di `public/OFL.txt`, `public/lucide-license.txt` dan `public/motion-license.txt`.

export type Data = Record<string, string>;
export type Row = {
  id: number;
  slug: string;
  kind: string;
  state: string;
  author: string;
  edited: number;
  due: number;
  note: string;
  data: Data;
};
export type User = { uid: string; email: string; role: string };
export const base: Data = {
  title: "SMA Cakrawala",
  level: "Sekolah Menengah Atas",
  logo: "/favicon.svg",
  zone: "Asia/Jakarta",
  intro:
    "Temukan minatmu, kembangkan bakat, dan bersiaplah meraih cita-cita bersama kami.",
  address: "Jl. Cakrawala No. 12, Kota Serang, Banten",
  hours: "Senin–Jumat, 07.30–15.30",
  email: "info@cakrawala.example",
  phone: "",
  wa: "",
  map: "",
  example: "Ya",
  nav: "Beranda\nProfil Sekolah\nProgram\nInformasi\nPenerimaan\nKontak",
  history:
    "Sekolah ini berawal dari kelas belajar masyarakat di Serang. Kini siswa belajar melalui eksperimen, proyek lintas mata pelajaran, dan kegiatan seni.",
  vision:
    "Menjadi sekolah tempat setiap murid berani bertanya, berkarya, dan peduli kepada sesama.",
  mission:
    "Membimbing murid melalui proyek nyata.\nMembangun kebiasaan membaca dan berdiskusi.\nMenghubungkan kelas dengan komunitas di sekitar sekolah.",
  greeting:
    "Selamat datang di SMA Cakrawala. Kami mengajak keluarga untuk melihat bagaimana para murid belajar, dari meneliti air di laboratorium hingga berlatih tari di sanggar.",
  facilityImage: "/p3.webp",
  facilities:
    "Perpustakaan, laboratorium sains, ruang robotika, dan sanggar seni.",
  privacy:
    "Situs ini menyimpan preferensi animasi pada perangkat Anda dan menghitung kunjungan serta interaksi tanpa menyimpan kata kunci pencarian. Akun staf dan riwayat perubahan disimpan untuk pengelolaan situs. Pendaftaran dilakukan melalui kanal sekolah yang terpisah.",
};
export const photos: Data = {
  "/p0.webp": "Praktikum kimia di laboratorium",
  "/p1.webp": "Perakitan robot beroda",
  "/p2.webp": "Latihan tari tradisional",
  "/p3.webp": "Perpustakaan sekolah",
  "/poster-sekolah.webp": "Ilustrasi gedung sekolah",
};
export function local(zone: string, ms = Date.now()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(ms)
      .map((p) => [p.type, p.value]),
  );
  return (
    parts.year +
    "-" +
    parts.month +
    "-" +
    parts.day +
    "T" +
    parts.hour +
    ":" +
    parts.minute
  );
}
export function tanggal(v: string, short = false) {
  if (!v) return "";
  const d = new Date(v.slice(0, 10) + "T00:00:00Z");
  return (
    d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: short ? "short" : "long",
      year: "numeric",
      timeZone: "UTC",
    }) + (v.length > 10 ? " · " + v.slice(11, 16) : "")
  );
}
export function status(r: Data, now: string) {
  return !r?.start
    ? "Jadwal belum tersedia"
    : now < r.start
      ? "Dibuka pada " + tanggal(r.start)
      : now < r.end
        ? "Pendaftaran dibuka"
        : "Pendaftaran ditutup";
}
export function href(r: Row) {
  return r.kind === "Program"
    ? "/program/" + r.slug
    : r.kind === "Penerimaan"
      ? "/penerimaan#" + r.slug
      : r.kind === "Identitas"
        ? "/profil"
        : "/informasi/" + r.slug;
}
export const labels: Record<string, string> = {
  title: "Judul atau nama",
  level: "Jenjang",
  intro: "Pengantar beranda",
  logo: "Logo",
  address: "Alamat",
  hours: "Jam layanan",
  email: "Email",
  phone: "Telepon",
  wa: "Nomor WhatsApp resmi (62…)",
  map: "Tautan peta",
  zone: "Zona waktu",
  nav: "Nama menu sesuai urutan (6 baris)",
  example: "Tampilkan penanda data contoh",
  history: "Sejarah",
  vision: "Visi",
  mission: "Misi",
  greeting: "Sambutan kepala sekolah",
  facilityImage: "Foto fasilitas",
  facilities: "Fasilitas",
  privacy: "Kebijakan privasi",
  category: "Kategori",
  featured: "Pilihan beranda",
  rank: "Urutan",
  summary: "Ringkasan",
  image: "Gambar sampul",
  body: "Uraian",
  target: "Sasaran peserta",
  contact: "Email kontak",
  date: "Tanggal publikasi",
  priority: "Prioritas (0–9)",
  start: "Mulai",
  end: "Selesai",
  place: "Lokasi",
  status: "Status kegiatan",
  year: "Tahun ajaran",
  steps: "Jadwal (waktu | tahapan per baris)",
  requirements: "Persyaratan (satu per baris)",
  cost: "Biaya terkonfirmasi",
  faq: "FAQ (pertanyaan | jawaban per baris)",
  channel: "Kanal pendaftaran terverifikasi",
  verified: "Tanggal verifikasi kanal",
  next: "Tahap berikutnya",
};
export const fields: Record<string, string[]> = {
  Identitas: Object.keys(base),
  Program: [
    "title",
    "category",
    "featured",
    "rank",
    "summary",
    "image",
    "body",
    "target",
    "contact",
  ],
  Berita: ["title", "date", "image", "body"],
  Pengumuman: ["title", "date", "priority", "end", "body"],
  Agenda: ["title", "start", "end", "status", "place", "body"],
  Penerimaan: [
    "title",
    "year",
    "start",
    "end",
    "steps",
    "requirements",
    "body",
    "cost",
    "faq",
    "next",
    "contact",
    "channel",
    "verified",
  ],
};
export const options: Record<string, string[]> = {
  zone: ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"],
  category: ["Akademik", "Ekstrakurikuler"],
  status: ["Sesuai jadwal", "Diubah", "Dibatalkan"],
  featured: ["Ya", "Tidak"],
  example: ["Ya", "Tidak"],
};

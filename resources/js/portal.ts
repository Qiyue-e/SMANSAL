import { rich } from "./rich";
import {
  base,
  photos,
  tanggal,
  status,
  href,
  local,
  type Row,
  type Data,
} from "./data";
export const e = (v: unknown = "") =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
export const icon = (name: string) =>
  `<svg class="i" aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`;
export const link = (url: string, name: string, i = "", c = "btn") =>
  `<a class="${c}" href="${e(url)}">${i ? icon(i) : ""}${e(name)}</a>`;
export const title = (s: string) => `<h2 data-words>${e(s)}</h2>`;
const lines = (s = "") =>
  s
    .split("\n")
    .filter(Boolean)
    .map((i) => `<li>${e(i).replace(" | ", " · ")}</li>`)
    .join("");
const para = (s: string) => `<p class="prose">${e(s)}</p>`;
const pages = [
  "/",
  "/profil",
  "/program",
  "/informasi",
  "/penerimaan",
  "/kontak",
];
const glyphs = [
  "house",
  "school",
  "graduation-cap",
  "newspaper",
  "clipboard-list",
  "phone",
];
const info = ["Berita", "Pengumuman", "Agenda"];
const search = (q = "", cls = "") =>
  `<form role="search" class="search ${cls}" action="/cari">${icon("search")}<input aria-label="Cari di situs" name="q" value="${e(q)}" placeholder="Cari informasi…" maxlength="100"><button aria-label="Cari" class="key">/</button></form>`;
export function view(
  url: URL,
  rows: Row[],
  images: Data,
  admin = "",
  captions: Data = {},
) {
  const path = url.pathname,
    query = url.searchParams,
    home = path === "/",
    section = "/" + path.split("/")[1],
    index = pages.indexOf(section);
  const school = rows.find((r) => r.kind === "Identitas")?.data || base,
    menus = school.nav.split("\n"),
    now = local(school.zone),
    zone = school.zone.endsWith("Jakarta")
      ? "WIB"
      : school.zone.endsWith("Makassar")
        ? "WITA"
        : "WIT";
  const all = (type: string) => rows.filter((r) => r.kind === type);
  const programs = all("Program").sort((a, b) => +a.data.rank - +b.data.rank);
  const periods = all("Penerimaan").sort((a, b) =>
    a.data.start.localeCompare(b.data.start),
  );
  const first = periods[0]?.data,
    reg = periods.length > 1 ? "Lihat jadwal per jalur" : status(first, now),
    cta = first?.start ? "Lihat Jadwal & Syarat" : "Info Penerimaan";
  const latest = (type: string) =>
    all(type).sort(
      (a, b) =>
        (b.data.date || "").localeCompare(a.data.date || "") ||
        b.edited - a.edited,
    );
  const notices = latest("Pengumuman")
    .filter((r) => !r.data.end || r.data.end > now)
    .sort((a, b) => +b.data.priority - +a.data.priority);
  const alert = notices.find((r) => +r.data.priority > 0),
    events = all("Agenda")
      .filter((r) => r.data.end > now)
      .sort((a, b) => a.data.start.localeCompare(b.data.start)),
    up = events.find((x) => x.data.status !== "Dibatalkan");
  let page =
    menus[index] ||
    (
      {
        "/cari": "Pencarian",
        "/admin": "Ruang Staf",
        "/privasi": "Kebijakan Privasi",
      } as Data
    )[path] ||
    "Halaman tidak ditemukan";
  const mediaAlt = new Map(
    rows.flatMap((r) =>
      Array.isArray(r.data.media)
        ? r.data.media.map((m) => ["/media/" + m.id, m.description] as const)
        : [],
    ),
  );
  const img = (src: string, cls = "") =>
    `<img loading="lazy" class="${cls}" src="${e(src)}" alt="${e(mediaAlt.get(src) || images[src] || photos[src])}">`;
  const contact = `<div class="contact">${[
    ["map-pin", school.address],
    ["clock", school.hours + " " + zone],
    ["mail", school.email, "mailto:"],
    ["phone", school.phone, "tel:"],
  ]
    .filter((a) => a[1])
    .map(
      ([i, s, h]) =>
        `<div>${icon(i)}${h ? link(h + s, s, "", "") : e(s)}</div>`,
    )
    .join(
      "",
    )}${school.map ? link(school.map, "Buka Peta", "map-pin", "sub") : ""} ${school.wa ? link("https://wa.me/" + school.wa, "WhatsApp", "phone", "sub") : ""}</div>`;
  const badge = `<span class="badge ${reg === "Pendaftaran dibuka" ? "open" : ""}">${e(reg)}</span>`;
  const cards = (a: Row[]) =>
    a.length
      ? `<div class="cards enter">${a.map((r) => `<article><a href="${href(r)}"><div class="cover">${img(r.data.image)}</div><div class="pad"><small>${e(r.data.category)}</small><h3>${e(r.data.title)}</h3><p>${e(r.data.summary)}</p></div></a></article>`).join("")}</div>`
      : para("Belum ada program dalam kategori ini.");
  function listing(a: Row[], empty: string) {
    return a.length
      ? `<div class="listing enter">${a
          .map(({ data: d, ...r }) => {
            const item = { ...r, data: d },
              event = r.kind === "Agenda",
              date = d.start || d.date;
            return `<article><a href="${href(item)}">${event ? `<div class="day">${e(date.slice(8, 10))}<span>${tanggal(date, true).split(" ")[1]}</span></div>` : d.thumb || d.image ? img(d.thumb ? "/media/" + d.thumb : d.image) : icon("megaphone")}<div><small>${event ? e(d.place) + " · " + d.start.slice(11) + " " + zone : e(tanggal(date))}</small><h3>${e(d.title)}</h3>${item.kind === "Berita" && d.summary ? para(d.summary) : ""}${event && d.status !== "Sesuai jadwal" ? e(d.status) : ""}</div></a></article>`;
          })
          .join("")}</div>`
      : para(empty);
  }
  const heading = (n: string, url: string, label: string) =>
    `<div class="heading">${title(n)}${link(url, label, "", "text")}</div>`;
  const tabs = (names: string[], current: string, root: string) =>
    `<nav class="tabs">${names.map((t) => link(root + encodeURIComponent(t), t, "", current === t ? "btn" : "sub")).join("")}</nav>`;
  const contactButton = (d: Data, name: string) =>
    link(d.contact ? "mailto:" + d.contact : "/kontak", name, "mail");
  let code = 200,
    body = "",
    desc = school.intro;
  const notfound = () => {
    code = 404;
    page = "Halaman tidak ditemukan";
    return `<h1>${page}</h1><p>Coba cari informasi lain atau kembali ke beranda.</p>${search()}${link("/", "Kembali ke Beranda", "house")}`;
  };
  if (admin) body = admin;
  else if (home) {
    const quick = [
      ["graduation-cap", "Program", "Akademik & ekskul", "/program"],
      [
        "calendar-days",
        "Agenda",
        up ? tanggal(up.data.start.slice(0, 10), true) : "Jadwal kegiatan",
        "/informasi?tab=Agenda",
      ],
      [
        "megaphone",
        "Pengumuman",
        notices.length + " informasi aktif",
        "/informasi?tab=Pengumuman",
      ],
      ["phone", "Kontak", "Hubungi sekolah", "/kontak"],
    ];
    const words = school.title.split(" ");
    body = `${alert ? `<aside class="notice">${icon("megaphone")}<strong>${e(alert.data.title)}</strong><span>${tanggal(alert.data.date, true)}</span>${link(href(alert), "Baca pengumuman", "", "text")}</aside>` : ""}
 <section class="hero">
 <div class="welcome">${badge}<h1>${e(words[0])} <span>${e(words.slice(1).join(" "))}</span></h1><p>${e(school.intro)}</p><div class="actions">${link("/penerimaan", cta, "calendar-days")}${link("#program-pilihan", "Jelajahi Program", "", "sub")}</div></div>
 <div id="tour"><img src="/poster-sekolah.webp" fetchpriority="high" alt="Ilustrasi sekolah"><span class="credit">Ilustrasi sekolah</span><button id="playTour" hidden>${icon("play")} Putar Tur 3D</button><a class="gallerylink" href="/profil#fasilitas">${icon("images")} Lihat Fasilitas</a></div></section>
 <section class="quick enter" aria-label="Akses cepat">${quick.map(([i, n, c, h]) => `<div><a href="${h}"><span class="tile">${icon(i)}</span><div><h3>${n}</h3><small>${e(c)}</small></div></a></div>`).join("")}</section>
 <section id="program-pilihan" tabindex="-1">${heading("Program Pilihan", "/program", "Lihat semua program")}${cards(programs.filter((r) => r.data.featured === "Ya").slice(0, 3))}</section>
 <section class="library"><div>${img(school.facilityImage || "/p3.webp", "parallax")}</div><div>${title("Fasilitas Sekolah")}${para(school.facilities)}${link("/profil#fasilitas", "Lihat Fasilitas", "images", "sub")}</div></section>
 <section class="updates"><div>${heading("Berita Terbaru", "/informasi", "Semua berita")}${listing(
   latest("Berita")
     .sort((a, b) => Number(!!b.data.pinned) - Number(!!a.data.pinned))
     .slice(0, 3),
   "Belum ada berita.",
 )}</div><div>${heading("Agenda", "/informasi?tab=Agenda", "Semua agenda")}${listing(events.slice(0, 3), "Belum ada agenda mendatang.")}</div></section>
 <section class="call">${title("Penerimaan Murid Baru")}${link("/penerimaan", cta, "calendar-days")}</section>`;
  } else if (path === "/profil") {
    body = `<h1>${e(school.title)}</h1><section class="split"><div>${title("Sambutan Kepala Sekolah")}${para(school.greeting)}${title("Sejarah")}${para(school.history)}</div><div class="box">${title("Visi")}${para(school.vision)}${title("Misi")}<ul>${lines(school.mission)}</ul></div></section><section id="fasilitas">${title("Fasilitas dan Galeri")}${para(school.facilities)}<div class="cards">${Object.entries(
      { ...photos, ...images },
    )
      .filter(
        ([s]) =>
          s !== school.logo &&
          (school.facilityImage === s ||
            s === "/poster-sekolah.webp" ||
            rows.some((r) => r.data.image === s)),
      )
      .map(
        ([s, a]) =>
          `<figure>${img(s)}<figcaption>${e(captions[s] || a)}</figcaption></figure>`,
      )
      .join("")}</div></section>`;
  } else if (path === "/program") {
    const cat = query.get("kategori") || "Semua";
    body = `<h1>Program Sekolah</h1>${tabs(["Semua", "Akademik", "Ekstrakurikuler"], cat, "/program?kategori=")}${cards(programs.filter((r) => cat === "Semua" || r.data.category === cat))}`;
  } else if (path === "/informasi") {
    const tab = info.find((t) => t === query.get("tab")) || "Berita",
      month = query.get("bulan") || "",
      archive = query.get("arsip") === "1";
    const list =
      tab === "Agenda"
        ? archive
          ? all(tab)
              .filter((r) => r.data.end <= now)
              .sort((a, b) => b.data.start.localeCompare(a.data.start))
          : events
        : tab === "Pengumuman"
          ? notices
          : latest(tab);
    body = `<h1>Informasi Sekolah</h1><div id="results">${tabs(info, tab, "/informasi?tab=")}<form class="filter"><input type="hidden" name="tab" value="${tab}"><label>Bulan <input type="month" name="bulan" value="${e(month)}"></label>${tab === "Agenda" ? `<label><input type="checkbox" name="arsip" value="1" ${archive ? "checked" : ""}> Arsip agenda</label>` : ""}<button class="sub">Terapkan</button>${month || archive ? link("/informasi?tab=" + tab, "Hapus filter", "", "text") : ""}</form>${listing(
      list.filter((r) => (r.data.date || r.data.start || "").startsWith(month)),
      month || archive
        ? "Tidak ada hasil untuk filter ini."
        : tab === "Agenda"
          ? "Belum ada agenda mendatang."
          : "Belum ada " + tab.toLowerCase() + ".",
    )}</div>`;
  } else if (index === 2 || index === 3) {
    const item = rows.find((r) => href(r) === path);
    if (!item) body = notfound();
    else {
      const d = item.data;
      page = d.title;
      desc = d.summary || d.body;
      body = `<article class="detail">${link(index === 2 ? section : "/informasi?tab=" + item.kind, "Kembali ke " + (index === 2 ? "Program" : item.kind), "", "text back")}<h1>${e(page)}</h1><small>${e(d.category || item.kind)} · Diperbarui ${tanggal(local(school.zone, item.edited).slice(0, 10))}</small>${d.byline ? para(d.byline) : ""}${d.image ? img(d.image, "articleimg").replace("<img ", '<img style="object-position:50% ' + Number(d.focus ?? 50) + '%" ') : ""}${d.start ? `<p>${tanggal(d.start)} – ${tanggal(d.end)} ${zone}<br>${e(d.place)} · ${e(d.status)}</p>` : ""}${d.summary ? para(d.summary) : ""}${d.rich ? rich(d.body, d.media) : para(d.body)}${d.target ? title("Sasaran Peserta") + para(d.target) : ""}<div class="actions">${index === 2 ? contactButton(d, "Kontak Program") : item.kind === "Pengumuman" ? link("/penerimaan", "Info Penerimaan") : ""}<button id="copy" class="sub">${icon("copy")} Salin tautan</button></div></article>`;
    }
  } else if (path === "/penerimaan") {
    body = `<h1>Penerimaan Murid Baru</h1>${
      periods.length
        ? periods
            .map(({ slug, data: d }) => {
              const open = status(d, now),
                action =
                  open === "Pendaftaran dibuka" && d.channel && d.verified
                    ? link(d.channel, "Daftar Sekarang", "", "btn register")
                    : d.start && now < d.start
                      ? link("#syarat-" + slug, "Lihat Persyaratan")
                      : open === "Pendaftaran ditutup" && d.next
                        ? link("#next-" + slug, "Lihat Tahap Berikutnya")
                        : contactButton(d, "Hubungi Panitia");
              return `<section class="box" id="${slug}"><div class="heading">${title(d.title + " · " + d.year)}<span class="badge ${open === "Pendaftaran dibuka" ? "open" : ""}">${open}</span></div>${d.start ? para(tanggal(d.start) + " – " + tanggal(d.end) + " " + zone) : ""}<div class="actions">${action}${action.includes("Hubungi Panitia") ? "" : contactButton(d, "Hubungi Panitia")}</div><div class="split"><div><h3>Jadwal penerimaan</h3><ol>${lines(d.steps || "Jadwal belum tersedia.")}</ol></div><div id="syarat-${slug}"><h3>Persyaratan</h3><ul>${lines(d.requirements || "Hubungi panitia untuk rincian.")}</ul></div></div><h3>Panduan dan biaya</h3>${para(d.body)}${para(d.cost || "Rincian biaya belum diumumkan.")}${d.next ? `<h3 id="next-${slug}">Tahap berikutnya</h3>${para(d.next)}` : ""}${
                d.faq
                  ? "<h3>Pertanyaan umum</h3>" +
                    d.faq
                      .split("\n")
                      .filter(Boolean)
                      .map(
                        (q) =>
                          `<details><summary>${e(q.split("|")[0])}</summary>${para(q.split("|").slice(1).join("|"))}</details>`,
                      )
                      .join("")
                  : ""
              }</section>`;
            })
            .join("")
        : badge +
          para("Silakan hubungi panitia untuk informasi terbaru.") +
          link("/kontak", "Hubungi Panitia")
    }`;
  } else if (path === "/kontak")
    body = `<h1>Kontak Sekolah</h1><section class="box">${title(school.title)}${contact}${!school.phone ? para("Nomor layanan belum tersedia.") : ""}</section>`;
  else if (path === "/privasi")
    body = `<h1>Kebijakan Privasi</h1>${para(school.privacy)}`;
  else if (path === "/cari") {
    const q = (query.get("q") || "").trim().slice(0, 100),
      term = q.toLowerCase();
    const sources = [
      ...rows
        .filter(
          (r) =>
            r.kind !== "Identitas" &&
            (r.kind !== "Pengumuman" || !r.data.end || r.data.end > now),
        )
        .map((r) => ({
          name: r.data.title,
          url: href(r),
          group: r.kind,
          date: r.data.date || r.data.start,
          text: Object.values(r.data).join(" "),
        })),
      ...pages.map((p, j) => ({
        name: menus[j],
        url: p,
        group: "Halaman",
        date: "",
        text: [
          school.intro,
          [
            school.history,
            school.vision,
            school.mission,
            school.greeting,
            school.facilities,
          ].join(" "),
          "Akademik dan ekstrakurikuler",
          "Agenda berita dan pengumuman",
          "Jadwal dan syarat penerimaan",
          [school.address, school.email, school.phone, school.hours].join(" "),
        ][j],
      })),
    ];
    const found = sources.filter((s) =>
      (s.name + " " + s.text).toLowerCase().includes(term),
    );
    body = `<h1>Pencarian</h1><div id="results">${search(q, "wide")}${
      !q
        ? para(
            "Masukkan kata kunci untuk mencari program, berita, atau informasi sekolah.",
          )
        : found.length
          ? [...new Set(found.map((s) => s.group))]
              .map(
                (k) =>
                  `<h2>${k}</h2>${found
                    .filter((s) => s.group === k)
                    .map((s) => {
                      const start = Math.max(
                        0,
                        s.text.toLowerCase().indexOf(term) - 30,
                      );
                      return `<article class="result">${link(s.url, s.name, "", "text")} <small>${tanggal(s.date)}</small>${para((start ? "…" : "") + s.text.slice(start, start + 145))}</article>`;
                    })
                    .join("")}`,
              )
              .join("")
          : `<p id="empty">Tidak ada hasil untuk “${e(q)}”.</p>${link("/cari", "Hapus filter", "", "sub")} ${link("/kontak", "Hubungi Sekolah")}`
    }</div>`;
  } else body = notfound();

  const brand = `<a class="brand" href="/"><img src="${e(school.logo)}" alt=""><b>${e(school.title)}</b></a>`;
  const html = `<a class="skip" href="#main">Lewati navigasi</a><div id="shade" hidden></div>
 <div class="frame"><aside id="side" aria-label="Menu utama"><div class="mast">${brand}<button id="close" aria-label="Tutup menu">${icon("x")}</button></div>
 ${search()}<span class="navtitle">Menu utama</span>
 <nav>${pages.map((p, j) => `<a href="${p}" aria-label="${e(menus[j])}" title="${e(menus[j])}" ${index === j ? 'aria-current="page"' : ""}>${icon(glyphs[j])}<span>${e(menus[j])}</span></a>`).join("")}<a class="pupil-link" href="/murid" title="Portal Murid" aria-label="Portal Murid">${icon("book-open-text")}<span>Portal Murid</span></a></nav>
 <div class="bottom"><div class="mountains"></div>
 <button id="reduce" role="switch" aria-checked="false" aria-label="Kurangi animasi" title="Kurangi animasi">${icon("accessibility")}<span>Kurangi animasi</span><i></i></button>
 ${link("/admin", admin ? "Ruang Staf" : "Masuk Staf", "log-in", admin ? "staff selected" : "staff")}</div></aside>
 <div id="panel"><header><button id="fold" aria-label="Lipat menu">${icon("panel-left-close")}</button><button id="menu" aria-label="Buka menu" aria-controls="side">${icon("menu")}</button><strong>${e(menus[index] || page)}</strong>${brand}
 <div class="right">${link("/cari", "", "search", "find")}<span class="today">${icon("calendar-days")}${new Date(now.slice(0, 10) + "T00:00:00Z").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</span>${link("/penerimaan", "Info Penerimaan", "graduation-cap", "btn topcta")}</div></header>
 <main id="main" tabindex="-1" class="${home ? "home" : ""}">${body}</main>
 <footer>${school.example === "Ya" ? '<p class="example">Situs demonstrasi · Identitas, jadwal, kontak, dan gambar masih berupa contoh.</p>' : ""}<div class="foot"><div>${brand}${contact}</div><div>${link("/privasi", "Kebijakan Privasi", "", "text")}${link("/admin", "Ruang Staf", "", "text")}</div></div></footer></div></div>
`;
  return { html, code, page, desc };
}

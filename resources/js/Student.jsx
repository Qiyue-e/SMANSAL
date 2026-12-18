import React, { useState, useEffect } from "react";
import {
  data as d,
  send,
  Form,
  Brand,
  Icon,
  Field,
  Card,
  ChangePassword,
  Logout,
  Table,
} from "./ui";
import { summary, percent, monday, shift } from "./study";
import Services from "./office/Services";
import { tanggal } from "./data";

const links = [
  ["", "Dashboard", "layout-grid"],
  ["jadwal", "Jadwal Kelas", "calendar-days"],
  ["hasil-studi", "Hasil Studi", "graduation-cap"],
  ["profil", "Profil Siswa", "user-round"],
  ...(d.role === "student" ? [["layanan", "Layanan TU", "files"]] : []),
];
const params = new URLSearchParams(location.search);
const [, , section = "", detail] = location.pathname.split("/");
const demo = d.role === "demo";
const format = (n) =>
  n == null
    ? "—"
    : Number(n).toLocaleString("id-ID", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
const initials = d.name
  ?.split(" ")
  .slice(0, 2)
  .map((w) => w[0])
  .join("");
const url = (page = "", extra = {}) =>
  "/murid" +
  (page ? "/" + page : "") +
  "?" +
  new URLSearchParams({ semester: term.id, ...extra });
const term =
  d.terms?.find((t) => t.id === Number(params.get("semester"))) ||
  d.terms?.find((t) => t.state === "Aktif") ||
  d.terms?.find((t) => t.starts <= d.today) ||
  d.terms?.[0];
const courses = (d.courses || []).filter((c) => c.term === term?.id);
const map = new Map(courses.map((c) => [c.id, c]));
const lessons = (d.lessons || [])
  .filter((l) => map.has(l.course))
  .map((l) => ({
    ...l,
    name: map.get(l.course).name,
    teacher: map.get(l.course).teacher,
  }));
const news = [
  ...(d.messages || []).map((n) => ({ ...n, id: -n.id })),
  ...(d.news || []),
].filter((n) => !n.term || n.term === term?.id);

function Notice({ item }) {
  return (
    <a className="notice" href={url("notifikasi", { id: item.id })}>
      <span className="tile">
        <Icon name="megaphone" />
      </span>
      <div>
        <h3>
          {item.title} {!item.seen && <span className="tag">Baru</span>}
        </h3>
        <small>{tanggal(item.created_at.slice(0, 10))}</small>
      </div>
      <Icon name="chevron-right" />
    </a>
  );
}
function Inbox() {
  const item = news.find((i) => i.id === Number(params.get("id")));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (item && !item.seen)
      send(item.id < 0 ? "/pesan/" + -item.id : "/baca/" + item.id).catch(() =>
        setFailed(true),
      );
  }, [item]);
  return item ? (
    <Card title={item.title}>
      <p className="pre">{item.body}</p>
      {item.attachment && (
        <a href={"/berkas/news/" + -item.id}>Unduh lampiran</a>
      )}
      {failed && <p>Gagal menandai sebagai dibaca.</p>}
      <a className="text" href={url("notifikasi")}>
        Semua notifikasi
      </a>
    </Card>
  ) : (
    <Card title="Semua Notifikasi" icon="bell">
      {news.length ? (
        news.map((i) => <Notice item={i} key={i.id} />)
      ) : (
        <p>Belum ada pengumuman.</p>
      )}
    </Card>
  );
}
function Lesson({ item }) {
  return (
    <a className="row" href={url("jadwal/" + item.course) + "#sesi-" + item.id}>
      <b>
        {item.starts.slice(0, 5)}–{item.ends.slice(0, 5)}
      </b>
      <div>
        <h3>{item.name}</h3>
        <small>
          {item.place} · {item.state}
        </small>
      </div>
      <Icon name="chevron-right" />
    </a>
  );
}
function Dashboard() {
  const today = lessons.filter((l) => l.day === d.today),
    next = lessons.find(
      (l) => l.state === "Terjadwal" && l.day + l.ends > d.today + d.clock,
    );
  const points = d.terms
    .slice()
    .reverse()
    .map((t) => ({
      ...t,
      ...summary(d.courses.filter((c) => c.term === t.id)),
    }))
    .filter((t) => t.final);
  return (
    <>
      <div className="welcome">
        <div>
          <small>
            {term.room} · {term.label}
          </small>
          <h1>Halo, {d.name.split(" ")[0]}!</h1>
          <p>
            {today.length
              ? "Hari ini ada " +
                today.filter((l) => l.state !== "Dibatalkan").length +
                " pelajaran."
              : "Hari ini tidak ada pelajaran."}
          </p>
        </div>
      </div>
      <div className="columns">
        <div className="columnstack">
          <Card title="Pelajaran Berikutnya" icon="clock">
            {next ? (
              <div className="highlight">
                <span className="tile">
                  <Icon name="book-open-text" />
                </span>
                <div className="grow">
                  <h2>{next.name}</h2>
                  <p>
                    {tanggal(next.day)} · {next.starts.slice(0, 5)} ·{" "}
                    {next.place}
                  </p>
                  <span className="inline">
                    <Icon name="user-round" />
                    {next.teacher}
                  </span>
                </div>
                <a className="primary" href={url("jadwal/" + next.course)}>
                  Buka Kelas
                </a>
              </div>
            ) : (
              <p>Belum ada jadwal berikutnya.</p>
            )}
          </Card>
          <Card
            title="Jadwal Hari Ini"
            icon="calendar-days"
            extra={
              <a className="text" href={url("jadwal")}>
                Lihat Jadwal
              </a>
            }
          >
            {today.length ? (
              today.map((l) => <Lesson item={l} key={l.id} />)
            ) : (
              <p>Tidak ada pelajaran hari ini.</p>
            )}
          </Card>
          <Card
            title="Pengumuman"
            icon="megaphone"
            extra={
              <a href={url("notifikasi")} className="text">
                Lihat Semua
              </a>
            }
          >
            {news.length ? (
              news.slice(0, 3).map((i) => <Notice item={i} key={i.id} />)
            ) : (
              <p>Belum ada pengumuman.</p>
            )}
          </Card>
        </div>
        <div className="columnstack">
          <Card title="Tren Nilai" icon="chart-line">
            {points.length ? (
              points.map((t) => (
                <a
                  className="trend"
                  href={url("hasil-studi", { semester: t.id })}
                  key={t.id}
                >
                  <small>{t.label}</small>
                  <meter
                    min="0"
                    max="100"
                    value={t.average}
                    aria-label={t.label}
                  />
                  <b>{format(t.average)}</b>
                </a>
              ))
            ) : (
              <p>Nilai akhir belum lengkap.</p>
            )}
          </Card>
          <Card title="Akses Cepat" icon="layout-grid">
            <div className="shortcuts">
              {[
                ["jadwal", "Jadwal Kelas", "calendar-days"],
                ["rekap", "Rekap Kehadiran", "clipboard-list"],
                ["hasil-studi", "Lihat Transkrip", "file-text"],
              ].map(([p, label, i]) => (
                <a
                  href={url(p, p === "hasil-studi" ? { transkrip: 1 } : {})}
                  key={p}
                >
                  <Icon name={i} />
                  {label}
                </a>
              ))}
            </div>
          </Card>
          <Card title="Keamanan Akun" icon="shield-check">
            <a className="secondary" href={url("ubah-password")}>
              <Icon name="key-round" />
              Ubah Password
            </a>
          </Card>
        </div>
      </div>
    </>
  );
}
function Schedule() {
  const [filter, setFilter] = useState("");
  const [week, setWeek] = useState(() =>
    monday(
      term.starts <= d.today &&
        term.id === d.terms.find((t) => t.starts <= d.today)?.id
        ? d.today
        : lessons[0]?.day || term.starts,
    ),
  );
  const [calendar, setCalendar] = useState(false);
  const items = courses.filter((c) =>
    (c.name + " " + c.teacher + " " + c.code)
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );
  return (
    <>
      <Card title="Jadwal Kelas" icon="calendar-days">
        <div className="filter">
          <input
            aria-label="Cari pelajaran"
            className="grow"
            placeholder="Cari mata pelajaran atau guru"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button className="secondary" onClick={() => setCalendar(!calendar)}>
            {calendar ? "Daftar kelas" : "Kalender mingguan"}
          </button>
        </div>
        {calendar && (
          <div className="inline">
            <button
              aria-label="Minggu lalu"
              onClick={() => setWeek(shift(week, -7))}
            >
              <Icon name="chevron-left" />
            </button>
            {tanggal(week, true)} – {tanggal(shift(week, 6), true)}
            <button
              aria-label="Minggu depan"
              onClick={() => setWeek(shift(week, 7))}
            >
              <Icon name="chevron-right" />
            </button>
          </div>
        )}
      </Card>
      {calendar ? (
        Array.from({ length: 7 }, (_, i) => shift(week, i)).map((day) => {
          const list = lessons.filter(
            (l) => l.day === day && items.some((c) => c.id === l.course),
          );
          return (
            <Card key={day} title={tanggal(day)}>
              {list.length ? (
                list.map((l) => <Lesson item={l} key={l.id} />)
              ) : (
                <small>Tidak ada jadwal</small>
              )}
            </Card>
          );
        })
      ) : (
        <div className="subjects">
          {items.map((c) => (
            <Card key={c.id} title={c.name} icon="book-open">
              <p>
                {c.code} · {c.teacher}
              </p>
              <a className="text" href={url("jadwal/" + c.id)}>
                Detail kelas <Icon name="chevron-right" />
              </a>
            </Card>
          ))}
          {!items.length && <p>Tidak ada kelas yang cocok.</p>}
        </div>
      )}
    </>
  );
}
function Correction({ lesson }) {
  return (
    <details>
      <summary>Ajukan koreksi</summary>
      <Form
        action="/koreksi"
        label="Kirim"
        params={
          lesson
            ? { field: "attendance", lesson: lesson.id, term: term.id }
            : { term: term.id }
        }
      >
        {lesson ? (
          <Field
            name="proposed"
            label="Status yang benar"
            options={["Hadir", "Izin", "Sakit", "Alpa"]}
          />
        ) : (
          <>
            <Field
              name="field"
              label="Data yang diubah"
              options={[
                ["city", "Kota"],
                ["address", "Alamat"],
                ["contact", "Kontak"],
              ]}
            />
            <Field name="proposed" label="Data yang benar" />
          </>
        )}
        <Field name="reason" label="Alasan" type="area" />
      </Form>
    </details>
  );
}
function Course() {
  const c = courses.find((c) => c.id === Number(detail));
  if (!c) return <p>Kelas tidak tersedia.</p>;
  const list = lessons.filter((l) => l.course === c.id);
  return (
    <>
      <Card
        title={c.name}
        icon="book-open"
        extra={
          <a className="text" href={url("jadwal")}>
            Kembali
          </a>
        }
      >
        <p>
          {c.code} · {term.room} · {c.teacher}
        </p>
        <b>Kehadiran {percent(list)}</b>
      </Card>
      {list.map((l) => (
        <section className="card" id={"sesi-" + l.id} key={l.id}>
          <small>
            {tanggal(l.day)} · {l.starts.slice(0, 5)}–{l.ends.slice(0, 5)} ·{" "}
            {l.place}
          </small>
          <h2>{l.topic}</h2>
          <p className="pre">{l.module}</p>
          <p>{l.journal}</p>
          {l.pdf && (
            <a className="text" href={"/modul/" + l.id}>
              <Icon name="download" />
              Unduh modul PDF
            </a>
          )}
          <span className="tag">
            {l.state}
            {l.status && " · " + l.status}
          </span>
          {!demo && l.state === "Terlaksana" && <Correction lesson={l} />}
        </section>
      ))}
      {!list.length && <p>Belum ada pertemuan.</p>}
    </>
  );
}
function Grades() {
  const trans = params.has("transkrip");
  const list = (trans ? d.terms.slice().reverse() : [term])
    .map((t) => {
      const items = d.courses.filter((c) => c.term === t.id);
      return { ...t, items, ...summary(items) };
    })
    .filter((t) => !trans || t.final);
  return (
    <>
      <Card
        title={trans ? "Transkrip Sementara" : "Hasil Studi"}
        icon="graduation-cap"
      >
        <b>
          {d.name} · {d.num}
        </b>
        <div className="inline noprint">
          <a
            className="text"
            href={url("hasil-studi", trans ? {} : { transkrip: 1 })}
          >
            {trans ? "Lihat hasil semester" : "Lihat transkrip"}
          </a>
          <button className="secondary" onClick={() => window.print()}>
            <Icon name="printer" />
            Cetak / Simpan PDF
          </button>
        </div>
      </Card>
      {list.length ? (
        list.map((t) => (
          <Card key={t.id} title={t.label}>
            <Table
              headers={["Kode", "Mata Pelajaran", "Nilai"]}
              rows={t.items.map((c) => [c.code, c.name, format(c.score)])}
            />
            <p>
              Rata-rata {t.final ? "akhir" : "sementara"}{" "}
              <b>{format(t.average)}</b>
            </p>
          </Card>
        ))
      ) : (
        <p>Belum ada semester dengan nilai lengkap.</p>
      )}
    </>
  );
}
function Profile() {
  return (
    <>
      <div className="identity">
        <Card title={d.name} icon="user-round">
          <p>{d.num}</p>
          <b>{term.room}</b>
          <small>Wali kelas · {term.mentor}</small>
        </Card>
        <Card title="Profil Siswa">
          <dl>
            {[
              ["Email sekolah", d.email],
              ["Kota", d.profile.city],
              ["Alamat", d.profile.address],
              ["Kontak", d.profile.contact],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value || "—"}</dd>
              </div>
            ))}
          </dl>
          {!demo && <Correction />}
        </Card>
      </div>
      <Card title="Riwayat Pengajuan">
        {d.requests.length ? (
          d.requests.map((r) => (
            <p key={r.id}>
              {r.proposed} · {r.answer || "Diajukan"}
            </p>
          ))
        ) : (
          <p>Belum ada pengajuan.</p>
        )}
      </Card>
    </>
  );
}
export default function Student() {
  if (!term)
    return (
      <main className="solo">
        Akun belum terhubung dengan kelas. Hubungi tata usaha.
        <Logout />
      </main>
    );
  const title =
    links.find(([p]) => p === section)?.[1] ||
    {
      "ubah-password": "Ubah Password",
      rekap: "Rekap Kehadiran",
      notifikasi: "Notifikasi",
    }[section] ||
    "Portal Murid";
  document.title = title + " · " + d.school;
  return (
    <>
      <a className="skip" href="#content">
        Lewati navigasi
      </a>
      <aside className="sidebar">
        <Brand />
        <small className="menuhead">MENU UTAMA</small>
        <nav>
          {links.map(([p, label, i], k) => (
            <a
              href={url(p)}
              key={p}
              className={p === section ? "selected" : ""}
            >
              <Icon name={i} />
              <span>{label}</span>
              <b>{["Dashboard", "Jadwal", "Hasil Studi", "Profil", "TU"][k]}</b>
            </a>
          ))}
        </nav>
        <div className="bottom">
          <a href="/">
            <Icon name="school" />
            Website Sekolah
          </a>
          <Logout />
        </div>
      </aside>
      <div className="panel">
        <header className="bar">
          <strong>{title}</strong>
          <div className="term">
            <select
              aria-label="Semester"
              value={term.id}
              onChange={(e) =>
                location.assign(url(section, { semester: e.target.value }))
              }
            >
              {d.terms.map((t) => (
                <option value={t.id} key={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <a className="bell" href={url("notifikasi")} aria-label="Notifikasi">
            <Icon name="bell" />
            {news.some((n) => !n.seen) && <i />}
          </a>
          <details className="account">
            <summary>
              <span className="avatar">{initials}</span>
              <span>
                {d.name}
                <small>{term.room}</small>
              </span>
              <Icon name="chevron-down" />
            </summary>
            <section>
              <a href={url("profil")}>Profil Siswa</a>
              <a href={url("ubah-password")}>Ubah Password</a>
              <a href="/">Website Sekolah</a>
              <Logout />
            </section>
          </details>
        </header>
        <main id="content">
          <h1 className="mobiletitle">{title}</h1>
          {demo && (
            <div className="demo">
              Akun demo · Data fiktif. Jangan masukkan informasi pribadi.
            </div>
          )}
          {{
            "": <Dashboard />,
            jadwal: detail ? <Course /> : <Schedule />,
            "hasil-studi": <Grades />,
            profil: <Profile />,
            layanan:
              d.role === "student" ? <Services period={term.id} /> : null,
            notifikasi: <Inbox />,
            rekap: (
              <Card title="Rekap Kehadiran">
                <Table
                  headers={[
                    "Mata pelajaran",
                    "Hadir",
                    "Izin",
                    "Sakit",
                    "Alpa",
                    "Persentase",
                  ]}
                  rows={courses.map((c) => {
                    const list = lessons.filter((l) => l.course === c.id);
                    return [
                      <a href={url("jadwal/" + c.id)} className="text">
                        {c.name}
                      </a>,
                      ...["Hadir", "Izin", "Sakit", "Alpa"].map(
                        (k) => list.filter((l) => l.status === k).length,
                      ),
                      percent(list),
                    ];
                  })}
                />
              </Card>
            ),
            "ubah-password": (
              <Card title="Ubah Password">
                {demo ? (
                  <p>Akun demo tidak menggunakan password.</p>
                ) : (
                  <ChangePassword />
                )}
              </Card>
            ),
          }[section] || <p>Halaman tidak ditemukan.</p>}
        </main>
      </div>
    </>
  );
}

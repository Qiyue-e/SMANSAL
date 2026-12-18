import React, { useState, useEffect, useRef } from "react";
import {
  data as d,
  Brand,
  Icon,
  Form,
  Logout,
  Field,
  Card,
  ChangePassword,
  send,
} from "../ui";
import {
  Action,
  F,
  Grid,
  link,
  params,
  labels,
  tag,
  api,
  SaveFile,
  termName,
  options,
  Panel,
  search,
  roleName,
} from "./shared";
import People from "./People";
import Services from "./Services";
import Academic from "./Academic";
import Archive, { Announcements } from "./Archive";
import Editorial from "./Editorial";
import Reports from "./Reports";
const names = [
  "layout-grid",
  "clipboard-list",
  "users",
  "key-round",
  "user-round-check",
  "calendar-days",
  "mail",
  "files",
  "megaphone",
  "notebook-pen",
  "chart-line",
  "settings",
  "shield-check",
  "user-round",
];
function Account() {
  return (
    <div className="two">
      <Card title="Keamanan akun" icon="shield-check">
        <p>
          {d.email} · {d.employee}
        </p>
        <ChangePassword />
      </Card>
      <Card title="Riwayat perangkat">
        <Grid
          rows={d.devices.map((x) => ({ Perangkat: x.label, Masuk: x.stamp }))}
        />
        <Action
          path="devices"
          label="Keluar dari perangkat lain"
          btn="secondary"
        />
      </Card>
    </div>
  );
}
function Staff() {
  const list = options(d.staff);
  return (
    <>
      <div className="two">
        <Card title="Undang staf">
          <Action path="staff" op="invite" label="Kirim undangan">
            <F name="name" label="Nama" />
            <F name="unit" label="Unit" />
            <F name="employee" label="ID pegawai" />
            <F name="email" type="email" label="Email resmi" />
            <F
              name="role"
              label="Jenis akun"
              items={[
                ["office", "Staf"],
                ["teacher", "Guru"],
              ]}
            />
          </Action>
        </Card>
        <Card title="Surat tugas">
          <Action path="staff" op="mandate" label="Beri akses">
            <F name="person" label="Staf" items={list} />
            <F name="duty" label="Peran" items={Object.entries(d.duties)} />
            <F
              name="scope"
              label="Kelas dipisah koma, * untuk semua. Pengesah memakai kode SKA, SKP, PIN, SKL atau UMUM."
            />
            <div className="two">
              <F
                type="date"
                name="starts"
                label="Mulai"
                defaultValue={d.today}
              />
              <F type="date" name="ends" label="Berakhir" optional />
            </div>
            <F name="reason" label="Dasar penugasan" />
          </Action>
        </Card>
      </div>
      <Card title="Daftar staf">
        {d.staff.map((a) => (
          <Panel
            key={a.id}
            title={
              a.employee +
              " · " +
              a.name +
              " · " +
              (a.active ? "Aktif" : "Nonaktif")
            }
          >
            <p>
              {a.email} · {a.unit}
            </p>
            <div className="two">
              {["reset", "toggle"].map((op) => (
                <Action
                  path="staff"
                  op={op}
                  key={op}
                  label={
                    op === "reset"
                      ? "Kirim undangan baru"
                      : a.active
                        ? "Nonaktifkan"
                        : "Aktifkan"
                  }
                  values={{ id: a.id }}
                >
                  <F
                    name="reason"
                    label="Alasan setelah verifikasi identitas"
                  />
                </Action>
              ))}
            </div>
          </Panel>
        ))}
      </Card>
      <Card title="Mandat aktif dan terjadwal">
        <Grid
          rows={d.mandates.map((m) => ({
            Petugas: list.find((x) => x[0] === m.person)?.[1],
            Peran: roleName(m.duty),
            Cakupan: m.scope,
            Mulai: m.starts,
            Akhir: m.ends,
            Tindakan: (
              <Action
                path="staff"
                op="end"
                label="Cabut"
                values={{ id: m.id }}
                btn="text"
              />
            ),
          }))}
        />
      </Card>
    </>
  );
}
function Home() {
  const t = d.tickets || [],
    late = t.filter((x) => !x.closed && x.due < d.today);
  return (
    <>
      <div className="tu-quick">
        {[
          ["registrasi", "Tambah Siswa"],
          ["registrasi", "Impor Data"],
          ["layanan", "Buat Surat"],
          ["jadwal", "Ubah Jadwal"],
          ["konten", "Buat Berita"],
          ["staf", "Undang staf"],
        ]
          .filter(
            ([p, s]) =>
              d.menu.includes(p) &&
              (s !== "Buat Surat" || d.role === "surat") &&
              (p !== "registrasi" || d.role === "siswa") &&
              (p !== "konten" || d.role === "editor"),
          )
          .map(([p, s]) => (
            <a key={s} className="secondary" href={link(p, { new: s })}>
              <Icon name="plus" />
              {s}
            </a>
          ))}
      </div>
      {d.editorial && (
        <div className="tu-stats">
          {["Draf", "Ditinjau", "Terjadwal", "Gagal terbit"].map((k) => (
            <a href={link("konten", { state: k })} key={k}>
              <small>{k === "Draf" ? "Draf Saya" : k}</small>
              <strong>
                {
                  d.editorial.filter(
                    (x) =>
                      x.state === k && (k !== "Draf" || x.author === d.uid),
                  ).length
                }
              </strong>
            </a>
          ))}
        </div>
      )}
      {d.tickets && <Services dashboard />}
      <div className="two">
        <Card title="Perlu perhatian" icon="circle-alert">
          {d.tickets && (
            <>
              <a
                className="row"
                href={link("layanan", { filter: "unassigned" })}
              >
                Belum ditugaskan{" "}
                <b>{t.filter((x) => !x.owner && !x.closed).length}</b>
              </a>
              <a className="row" href={link("layanan", { filter: "sync" })}>
                Belum tersinkron <b>{t.filter((x) => x.sync).length}</b>
              </a>
              <a className="row" href={link("layanan", { filter: "late" })}>
                Lewat tenggat <b>{late.length}</b>
              </a>
            </>
          )}
          {d.drafts && (
            <a className="row" href={link("jadwal")}>
              Bentrok jadwal{" "}
              <b>{d.drafts.reduce((s, t) => s + t.conflicts.length, 0)}</b>
            </a>
          )}
          {d.batches && (
            <a className="row" href={link("registrasi")}>
              Proses perlu tinjauan{" "}
              <b>
                {
                  d.batches.filter((b) =>
                    ["Tertahan", "Menunggu persetujuan"].includes(b.state),
                  ).length
                }
              </b>
            </a>
          )}
          {d.records && (
            <a className="row" href={link("surat")}>
              Disposisi terlambat{" "}
              <b>
                {
                  d.records.filter(
                    (x) => x.deadline < d.today && x.state !== "Ditutup",
                  ).length
                }
              </b>
            </a>
          )}
          {d.role === "sistem" && (
            <a className="row" href={link("staf")}>
              Kelola akun dan mandat staf
            </a>
          )}
          {d.editorial && (
            <a className="row" href={link("konten")}>
              Buka ruang redaksi
            </a>
          )}
        </Card>
        <Messages />
      </div>
    </>
  );
}
function Messages() {
  return (
    <Card title="Notifikasi" icon="bell">
      {!d.messages.length && <p>Tidak ada pemberitahuan baru.</p>}
      {d.messages.slice(0, 30).map((x) => (
        <div key={x.id} className="tu-line">
          <b>{x.title}</b>
          <p>{x.body}</p>
          {!x.seen && (
            <Form label="Tandai dibaca" btn="text" action={"/pesan/" + x.id} />
          )}
        </div>
      ))}
    </Card>
  );
}
export default function Office() {
  const [open, menu] = useState(false);
  const Page = {
    dashboard: Home,
    siswa: People,
    akun: People,
    registrasi: People,
    layanan: Services,
    surat: Archive,
    arsip: Archive,
    konten: Editorial,
    pengumuman: Announcements,
    jadwal: Academic,
    laporan: Reports,
    saya: Account,
    staf: Staff,
    audit: () => (
      <Card title="Riwayat tindakan">
        <Grid rows={d.audit} />
      </Card>
    ),
  }[d.section];
  return (
    <div
      className="tu-shell"
      onKeyDown={(e) => e.key === "Escape" && menu(false)}
    >
      <a className="skip" href="#office-main">
        Lewati navigasi
      </a>
      <aside className={"tu-side " + (open ? "show" : "")}>
        <a href="/" className="tu-brand">
          <img src="/favicon.svg" width="42" alt="" />
          <span>
            Tata Usaha<small>{d.school}</small>
          </span>
        </a>
        <nav>
          {d.menu.map((k) => (
            <a
              key={k}
              href={link(k)}
              aria-current={k === d.section ? "page" : undefined}
            >
              <Icon name={names[Object.keys(labels).indexOf(k)]} />
              {labels[k]}
            </a>
          ))}
        </nav>
        {d.roles.includes("guru") && <a href="/akademik">Ruang guru</a>}
        <Logout />
      </aside>
      {open && (
        <button
          aria-label="Tutup menu"
          className="tu-shade"
          onClick={() => menu(false)}
        />
      )}
      <div className="tu-main">
        <header className="tu-top">
          <button
            className="tu-menu"
            onClick={() => menu(true)}
            aria-label="Buka menu"
          >
            <Icon name="menu" />
          </button>
          <form className="tu-find" action={link(d.section).split("?")[0]}>
            <Icon name="search" />
            <input
              name="q"
              aria-label="Cari"
              defaultValue={params.get("q") || ""}
              placeholder="Cari nama, nomor siswa, tiket, atau surat"
            />
            <input type="hidden" name="term" value={d.term} />
          </form>
          <select
            aria-label="Semester"
            value={d.term}
            onChange={(e) =>
              location.assign(link(d.section, { term: e.target.value }))
            }
          >
            {d.terms.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label} · {x.state}
              </option>
            ))}
          </select>
          <details className="tu-pop">
            <summary aria-label="Notifikasi">
              <Icon name="bell" />
              {d.messages.filter((m) => !m.seen).length}
            </summary>
            <div>
              <Messages />
            </div>
          </details>
          <details className="tu-pop">
            <summary>
              <span className="avatar">{d.name.slice(0, 1)}</span>
              <Icon name="chevron-down" />
            </summary>
            <div>
              <b>{d.name}</b>
              <p>
                {d.unit} · {d.scope.join(", ")}
              </p>
              <Action path="role" label="Gunakan peran">
                <F
                  items={d.roles.map((k) => [k, roleName(k)])}
                  label="Peran aktif"
                  name="role"
                  defaultValue={d.role}
                />
              </Action>
              <a className="text" href={link("saya")}>
                Akun Saya
              </a>
              <Logout />
            </div>
          </details>
        </header>
        <main id="office-main" className="tu-body">
          <div>
            <small>
              {roleName(d.role)} · {d.name} · {d.unit || d.school} ·{" "}
              {d.scope.join(", ")}
            </small>
            <h1>{labels[d.section]}</h1>
          </div>
          {params.get("q") && (
            <div className="tu-actions">
              Cari juga di{" "}
              {["siswa", "layanan", "arsip", "konten"]
                .filter((k) => d.menu.includes(k))
                .map((k) => (
                  <a
                    className="text"
                    key={k}
                    href={link(k, { q: params.get("q") })}
                  >
                    {labels[k]}
                  </a>
                ))}
            </div>
          )}
          <Page />
        </main>
      </div>
    </div>
  );
}

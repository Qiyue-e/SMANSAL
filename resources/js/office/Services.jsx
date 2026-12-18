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
const kinds = {
  name: "Koreksi nama",
  dob: "Tanggal lahir",
  num: "Nomor siswa",
  city: "Kota",
  contact: "Kontak",
  address: "Alamat",
  recovery: "Pemulihan akun",
  registration: "Registrasi",
  grade: "Koreksi nilai",
  attendance: "Koreksi kehadiran",
};
const titles = { ...kinds, ...d.letters };
const pupil = d.role === "student";
const code = (t) => "TU-" + String(t.id).padStart(3, "0");
function Create({ period }) {
  const list = Object.entries(titles).filter(
    ([k]) =>
      k !== "UMUM" &&
      (!params.has("source") ||
        ["name", "dob", "num", "address", "city"].includes(k)) &&
      (d.role === "surat" ? d.letters[k] : pupil || !d.letters[k]),
  );
  const [kind, set] = useState(list[0]?.[0]);
  const isLetter = d.letters[kind];
  return (
    <Panel title="Buat permohonan" open={params.has("new")}>
      <Action
        path="ticket"
        op="open"
        values={{
          term: period,
          kind,
          ...(params.get("source") ? { source: params.get("source") } : {}),
        }}
        label="Buat tiket"
      >
        {!pupil && (
          <F
            name="student"
            defaultValue={params.get("student") || undefined}
            label="Pemohon"
            items={
              d.students?.map((a) => [
                a.id,
                a.num + " · " + a.name + " · " + a.room,
              ]) || []
            }
          />
        )}
        <F
          label="Jenis layanan"
          items={list}
          value={kind}
          onChange={(e) => set(e.target.value)}
        />
        {isLetter ? (
          <>
            <F label="Penerima" name="recipient" />
            <F label="Pengambilan" name="method" items={["Digital", "Loket"]} />
          </>
        ) : (
          !["registration", "recovery"].includes(kind) && (
            <>
              {kind === "grade" && (
                <F
                  label="Pelajaran"
                  items={options(d.courses.filter((c) => c.term === period))}
                  name="course"
                />
              )}
              {kind === "attendance" && (
                <F
                  label="Pertemuan"
                  name="lesson"
                  items={
                    pupil
                      ? d.lessons
                          .filter(
                            (l) =>
                              l.state === "Terlaksana" &&
                              d.courses.some(
                                (c) => c.term === period && c.id === l.course,
                              ),
                          )
                          .map((l) => [l.id, l.day + " · " + l.topic])
                      : undefined
                  }
                  type="number"
                />
              )}
              <F
                name="proposed"
                label="Usulan baru"
                type={kind === "dob" ? "date" : "text"}
                items={
                  kind === "attendance"
                    ? ["Hadir", "Izin", "Sakit", "Alpa"]
                    : undefined
                }
              />
            </>
          )
        )}
        <F
          label={isLetter ? "Tujuan penggunaan" : "Alasan"}
          type="area"
          name="reason"
        />
        <F
          label="Berkas pendukung · PDF, JPG, PNG, WebP"
          type="file"
          name="file"
          optional={!["name", "num", "dob"].includes(kind)}
        />
      </Action>
    </Panel>
  );
}
export function Ticket({ t }) {
  const x = t.details,
    letter = d.letters[t.kind],
    owner = d.uid === t.owner;
  const button = (op, label, children, btn = "secondary") => (
    <Action
      path="ticket"
      op={op}
      label={label}
      values={{ id: t.id, version: t.version }}
      btn={btn}
    >
      {children}
    </Action>
  );
  const msg = <F name="message" label="Pesan untuk pemohon" type="area" />;
  const verify = (
    <F
      type="checkbox"
      name="verified"
      label="Data resmi dan persyaratan sudah saya periksa"
    />
  );
  const draft = [
    d.school,
    letter,
    "Nomor [dialokasikan setelah disetujui]",
    x.recipient ? "Kepada " + x.recipient : "",
    t.student
      ? "Menerangkan bahwa " +
        t.name +
        " (" +
        t.num +
        "), kelas " +
        t.room +
        " pada " +
        termName(t.term) +
        "."
      : "",
    x.reason,
  ]
    .filter(Boolean)
    .join("\n\n");
  const canReview = letter ? d.role === "pengesah" : d.role === "kepala";
  return (
    <div className="tu-ticket">
      <div className="tu-actions">
        <b>
          {code(t)} · {titles[t.kind]}
        </b>
        {tag(t.state)}
        {!t.closed && t.due < d.today && tag("Terlambat")}
      </div>
      <p>
        {t.name} · {t.room} · {termName(t.term)} · Tenggat {t.due}
      </p>
      {t.source && <small>Terhubung ke TU-{t.source}</small>}
      {t.number && <h3>{t.number}</h3>}
      {!pupil && t.retention && <small>Tinjau arsip {t.retention}</small>}
      {t.document && (
        <a className="text" href={"/berkas/letter/" + t.id}>
          Unduh PDF final
        </a>
      )}
      {x.recipient && (
        <p>
          Kepada {x.recipient} · {x.method}
        </p>
      )}
      {x.proposed && (
        <p>
          {x.old || "Usulan"} → <b>{x.proposed}</b>{" "}
          {x.course && " · Mapel #" + x.course}{" "}
          {x.lesson && " · Sesi #" + x.lesson}
        </p>
      )}
      {x.draft && (
        <details open>
          <summary>{t.number ? "Naskah disetujui" : "DRAF"}</summary>
          <p className="pre">{x.draft}</p>
          <p>{Object.values(x.snapshot || {}).join(" · ")}</p>
        </details>
      )}
      {t.steps.map((s) => (
        <div key={s.id} className="tu-line">
          <small>
            {s.stamp.slice(0, 16)} · {s.private ? "Internal · " : ""}
            {s.state}
          </small>
          <p className="pre">{s.body}</p>
          {s.attachment && (
            <a className="text" href={"/berkas/step/" + s.id}>
              Lihat lampiran
            </a>
          )}
        </div>
      ))}
      {pupil && letter && (
        <a
          className="text"
          href={"/murid/layanan?new=1&semester=" + t.term + "&source=" + t.id}
        >
          Ajukan koreksi data terkait surat
        </a>
      )}
      {pupil ? (
        <>
          {t.state === "Baru" && button("cancel", "Batalkan permohonan")}
          {t.state === "Perlu dilengkapi" &&
            button(
              "reply",
              "Kirim perbaikan",
              <>
                <F type="area" label="Tanggapan" name="message" />
                <F name="file" type="file" label="Berkas" optional />
              </>,
            )}
        </>
      ) : (
        <>
          {!t.closed && (
            <Panel title="Catatan internal">
              {button(
                "note",
                "Tambah catatan",
                <F label="Hanya untuk petugas" name="message" type="area" />,
              )}
            </Panel>
          )}
          {!t.closed &&
            d.role === "kepala" &&
            ["Baru", "Diproses"].includes(t.state) &&
            !t.teacher &&
            !t.number && (
              <Panel title="Alihkan tugas">
                {button(
                  "assign",
                  "Tugaskan",
                  <F name="person" label="Petugas" items={options(d.agents)} />,
                )}
              </Panel>
            )}
          {t.state === "Baru" &&
            ["siswa", "surat"].includes(d.role) &&
            button("claim", "Ambil tugas", null, "primary")}
          {t.sync && (
            <>
              {tag("Belum tersinkron")} {button("retry", "Coba lagi")}
            </>
          )}
          {owner && t.state === "Diproses" && !t.number && (
            <>
              {letter && (
                <>
                  <Panel title="Siapkan draf surat" open>
                    {button(
                      "draft",
                      "Simpan draf",
                      <>
                        <F
                          name="draft"
                          label={"Templat · " + letter}
                          type="area"
                          rows={10}
                          defaultValue={x.draft || draft}
                        />
                        {verify}
                      </>,
                    )}
                  </Panel>
                  {x.draft &&
                    button(
                      "submit",
                      "Ajukan kepada pengesah",
                      <>
                        <input type="hidden" name="draft" value={x.draft} />
                        {verify}
                      </>,
                      "primary",
                    )}
                </>
              )}
              {!letter &&
                (["recovery", "registration", "grade", "attendance"].includes(
                  t.kind,
                ) ? (
                  <Panel title="Tandai selesai">
                    {d.role === "guru" && (
                      <a href="/akademik" className="text">
                        Buka ruang guru
                      </a>
                    )}
                    {button("finish", "Selesaikan", msg)}
                  </Panel>
                ) : (
                  button("submit", "Minta persetujuan", verify, "primary")
                ))}
              <Panel title="Minta kelengkapan">
                {button("more", "Kirim petunjuk", msg)}
              </Panel>
              <Panel title="Tolak">
                {button("reject", "Tolak dengan alasan", msg)}
              </Panel>
            </>
          )}
          {canReview && t.state === "Menunggu persetujuan" && (
            <>
              {button("approve", "Setujui revisi ini", null, "primary")}
              <Panel title="Kembalikan untuk revisi">
                {button("return", "Kembalikan", msg)}
              </Panel>
              <Panel title="Tolak usulan">
                {button("reject", "Tolak", msg)}
              </Panel>
            </>
          )}
          {owner &&
            t.state === "Menunggu tanda tangan" &&
            button(
              "signed",
              "Catat tanda tangan",
              <>
                <F
                  label="Salinan final PDF"
                  type="file"
                  name="file"
                  accept=".pdf"
                  optional={x.method === "Loket"}
                />
                <F
                  name="signed"
                  type="checkbox"
                  label="Salinan cocok dan telah ditandatangani"
                />
              </>,
            )}
          {owner &&
            t.state === "Siap diambil" &&
            button(
              "handover",
              "Catat penyerahan",
              <>
                <F name="message" label="Nama penerima, tanggal dan kanal" />
                <F
                  name="file"
                  type="file"
                  label="Bukti serah terima"
                  optional={t.kind !== "UMUM"}
                />
              </>,
            )}
          {t.number && t.state === "Selesai" && d.role === "surat" && (
            <Panel title="Cabut dan buat pengganti">
              {button("revoke", "Cabut dan buat tiket pengganti", msg)}
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
export default function Services({ period = d.term, dashboard = false }) {
  const [query, set] = useState(params.get("q") || "");
  const [filter, select] = useState(params.get("filter") || "");
  const [selected, open] = useState(Number(params.get("ticket")) || 0);
  const [props, update] = useState({});
  const all = d.tickets || [],
    pick = (t, k) =>
      !k ||
      {
        mine: t.owner === d.uid && !t.closed,
        unassigned: !t.owner && !t.closed,
        sync: t.sync,
        late: !t.closed && t.due < d.today,
        done:
          t.state === "Selesai" &&
          new Date(t.closed).toLocaleDateString("sv-SE", {
            timeZone: d.zone,
          }) === d.today,
      }[k] ||
      t.state === k;
  const list = all.filter(
    (t) =>
      pick(t, filter) &&
      search(
        [
          t.name,
          t.room,
          t.num,
          t.number,
          code(t),
          "TU-" + t.id,
          titles[t.kind],
          t.officer,
        ].join(" "),
        query,
      ) &&
      Object.entries(props).every(([k, v]) => !v || String(t[k]).startsWith(v)),
  );
  const t = all.find((t) => t.id === selected);
  const change = (k, v) => update({ ...props, [k]: v });
  return (
    <>
      {pupil && (
        <Card title="Status registrasi">
          <p>
            {termName(period)} ·{" "}
            {d.registrations?.find((x) => x.term === period)?.status ||
              "Belum daftar ulang"}
          </p>
          <Grid
            rows={(d.registrations || [])
              .filter((x) => x.term === period)
              .map((x) => ({
                Tanggal: x.stamp.slice(0, 10),
                Status: x.status,
                Catatan: x.message,
              }))}
          />
        </Card>
      )}
      {!pupil && (
        <div className="tu-stats">
          {[
            ["Baru", "Permohonan baru"],
            ["Menunggu persetujuan", "Menunggu persetujuan"],
            ["late", "Melewati tenggat"],
            ["done", "Selesai hari ini"],
          ].map(([k, label]) => (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => select(filter === k ? "" : k)}
            >
              <small>{label}</small>
              <strong>{all.filter((t) => pick(t, k)).length}</strong>
            </button>
          ))}
        </div>
      )}
      {!dashboard && (pupil || ["siswa", "surat"].includes(d.role)) && (
        <Create period={period} />
      )}
      <Card
        title={pupil ? "Tiket Saya" : "Antrean layanan"}
        icon="clipboard-list"
      >
        <div className="tu-actions">
          <input
            type="search"
            value={query}
            placeholder="Cari tiket"
            aria-label="Cari tiket"
            onChange={(e) => set(e.target.value)}
          />
          {!pupil && (
            <select
              aria-label="Status"
              value={filter}
              onChange={(e) => select(e.target.value)}
            >
              {[
                ["", "Semua status"],
                ["mine", "Tugas saya"],
                ["late", "Terlambat"],
                ["unassigned", "Tanpa petugas"],
                ["sync", "Belum tersinkron"],
                ["done", "Selesai hari ini"],
                ...[...new Set(all.map((x) => x.state))].map((s) => [s, s]),
              ].map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          )}
        </div>
        {!pupil && (
          <Panel title="Filter lanjutan">
            <div className="tu-filter">
              {[
                ["room", "Kelas"],
                ["kind", "Layanan"],
                ["officer", "Petugas"],
                ["created_at", "Tanggal masuk"],
                ["due", "Tenggat"],
              ].map(([k, label], i) => (
                <F
                  label={label}
                  key={k}
                  optional
                  type="date"
                  onChange={(e) => change(k, e.target.value)}
                  items={
                    i < 3
                      ? [
                          ["", "Semua"],
                          ...[
                            ...new Set(all.map((x) => x[k]).filter(Boolean)),
                          ].map((v) => [v, titles[v] || v]),
                        ]
                      : undefined
                  }
                />
              ))}
            </div>
          </Panel>
        )}
        <Grid
          empty={
            !all.length ? "Belum ada tiket." : "Tidak ada tiket yang cocok."
          }
          rows={list.map((x) => ({
            Tiket: (
              <button className="text" onClick={() => open(x.id)}>
                {code(x)}
              </button>
            ),
            Layanan: titles[x.kind],
            ...(!pupil
              ? {
                  Pemohon: x.name || x.details.recipient,
                  Petugas: x.officer || "Belum ditugaskan",
                }
              : {}),
            Status: tag(x.state),
            Tenggat:
              !x.closed && x.due < d.today
                ? tag("Terlambat · " + x.due)
                : x.due,
            Detail: (
              <button onClick={() => open(x.id)} className="text">
                Buka
              </button>
            ),
          }))}
        />
      </Card>
      {t && (
        <Dialog close={() => open(0)}>
          <Ticket key={t.id} t={t} />
        </Dialog>
      )}
      {pupil && (
        <>
          <Card title="Dokumen Saya">
            <Grid
              rows={all
                .filter((x) => x.number)
                .map((x) => ({
                  Nomor: x.number,
                  Tanggal: x.signed_at?.slice(0, 10),
                  Status: x.state,
                  PDF: x.document ? (
                    <a href={"/berkas/letter/" + x.id}>Unduh</a>
                  ) : null,
                }))}
            />
          </Card>
          <Card title="Riwayat Registrasi">
            <Grid
              rows={d.registrations.map((x) => ({
                Semester: termName(x.term),
                Tanggal: x.stamp.slice(0, 10),
                Status: x.status,
                Pesan: x.message,
              }))}
            />
          </Card>
        </>
      )}
    </>
  );
}
function Dialog({ children, close }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog className="tu-dialog" ref={ref} onCancel={close}>
      <button className="text" onClick={close}>
        Tutup <Icon name="x" />
      </button>
      {children}
    </dialog>
  );
}

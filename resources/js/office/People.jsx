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
const keys = ["num", "name", "dob", "entry", "room", "status", "email"];
const names = [
  "Nomor siswa",
  "Nama lengkap",
  "Tanggal lahir",
  "Tahun masuk",
  "Kelas",
  "Status",
  "Email sekolah",
];
async function load(file) {
  let rows;
  if (file.name.toLowerCase().endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    rows = await readSheet(file);
  } else {
    const papa = (await import("papaparse")).default;
    const result = papa.parse(await file.text(), { skipEmptyLines: "greedy" });
    if (result.errors.length)
      throw Error("CSV tidak valid. Periksa pemisah kolom.");
    rows = result.data;
  }
  const header = rows.shift();
  if (
    !header ||
    !names.every((n, i) => [n, keys[i]].includes(String(header[i]).trim()))
  )
    throw Error("Gunakan urutan kolom dari templat.");
  return rows
    .filter((row) => row.some(Boolean))
    .map((row) =>
      Object.fromEntries(
        keys.map((key, i) => [
          key,
          row[i] instanceof Date
            ? row[i].toISOString().slice(0, 10)
            : String(row[i] ?? "").trim(),
        ]),
      ),
    );
}
function Compare({ rows }) {
  return (
    <Grid
      rows={rows.map((r, i) => ({
        Baris: i + 2,
        Nomor: r.after.num,
        Sebelum: r.before
          ? [
              r.before[1],
              r.before[2],
              r.before[3],
              r.before[5],
              r.before[6],
            ].join(" · ")
          : "Baru",
        Sesudah: [
          r.after.name,
          r.after.room,
          r.after.standing,
          r.after.dob,
          r.after.entry,
        ].join(" · "),
        Akses: ["Pindah", "Nonaktif", "Lulus"].includes(r.after.standing)
          ? "Ikuti kebijakan nonaktif/alumni"
          : "Aktif",
      }))}
    />
  );
}
function Import() {
  const [kind, set] = useState("Tambah"),
    [result, show] = useState(null),
    [busy, work] = useState(""),
    [error, fail] = useState(""),
    [file, select] = useState(null);
  const form = useRef(null);
  async function check(submit) {
    work("Membaca baris…");
    fail("");
    try {
      const body = new FormData(form.current);
      const rows = file
        ? await load(file)
        : [Object.fromEntries(keys.map((k) => [k, String(body.get(k) || "")]))];
      work((submit ? "Mengajukan " : "Memeriksa ") + rows.length + " baris…");
      const v = await api(
        "batch",
        {
          kind,
          op: submit ? "submit" : "preview",
          token: result?.token,
          rows: JSON.stringify(rows),
        },
        form.current,
      );
      if (v.reload) return location.assign(link("registrasi"));
      show(v);
    } catch (e) {
      fail(e.message);
    } finally {
      work("");
    }
  }
  return (
    <Card title="Pendaftaran dan perubahan kelas" icon="users">
      <div className="tu-actions">
        <button
          className="secondary"
          onClick={() =>
            SaveFile("Templat-SMANSAL", [
              names,
              [
                "0000000001",
                "Nama Contoh",
                "2010-05-19",
                "2026",
                "X-1",
                "Terverifikasi",
                "",
              ],
            ])
          }
        >
          Unduh templat XLSX
        </button>
        <small>Gunakan teks untuk nomor. Hapus baris contoh.</small>
      </div>
      <form
        className="columnstack"
        ref={form}
        onChange={() => show(null)}
        onSubmit={(e) => {
          e.preventDefault();
          check(false);
        }}
      >
        <div className="tu-filter">
          <F
            name="kind"
            label="Proses"
            value={kind}
            onChange={(e) => set(e.target.value)}
            items={[
              "Tambah",
              "Perbarui",
              "Pindah",
              "Kenaikan",
              "Mutasi masuk",
              "Mutasi keluar",
              "Kelulusan",
              "Nonaktif",
            ]}
          />
          <F
            name="effective"
            type="date"
            label="Berlaku mulai"
            min={d.today}
            defaultValue={d.today}
          />
          <F
            type="file"
            accept=".xlsx,.csv"
            label="Impor Excel atau CSV"
            optional
            onChange={(e) => select(e.target.files[0])}
          />
        </div>
        {!file && (
          <div className="tu-filter">
            <F name="num" label="Nomor siswa" inputMode="numeric" />
            {["Tambah", "Perbarui"].includes(kind) && (
              <>
                <F
                  name="name"
                  label="Nama lengkap"
                  optional={kind !== "Tambah"}
                />
                <F
                  type="date"
                  name="dob"
                  label="Tanggal lahir"
                  optional={kind !== "Tambah"}
                />
                <F
                  name="entry"
                  label="Tahun masuk"
                  optional={kind !== "Tambah"}
                />
              </>
            )}
            {["Tambah", "Kenaikan", "Pindah", "Mutasi masuk"].includes(
              kind,
            ) && (
              <F
                name="room"
                label="Kelas tujuan"
                items={options(d.rooms, "room", "room")}
              />
            )}
            {kind === "Tambah" && (
              <F
                name="status"
                label="Status"
                items={[
                  "Terverifikasi",
                  "Perlu dilengkapi",
                  "Belum daftar ulang",
                ]}
              />
            )}
          </div>
        )}
        <F
          name="reason"
          label="Alasan, referensi keputusan dan sekolah asal atau tujuan bila mutasi"
        />
        <F
          name="file"
          type="file"
          label="Dokumen keputusan atau rujukan"
          optional={
            ![
              "Kenaikan",
              "Mutasi masuk",
              "Mutasi keluar",
              "Kelulusan",
            ].includes(kind)
          }
        />
        <F
          name="confirmed"
          type="checkbox"
          optional
          label="Kecocokan nama dan tanggal lahir sudah ditinjau"
        />
        <F
          name="verified"
          type="checkbox"
          label="Penerimaan, kelengkapan berkas dan keputusan terkait telah saya periksa"
        />
        <button className="secondary" disabled={!!busy}>
          Periksa dan bandingkan
        </button>
        {busy && (
          <div role="status">
            {busy}
            <progress />
          </div>
        )}
        {error && (
          <div className="warning" role="alert">
            {error}
          </div>
        )}
        {result?.message && <p>{result.message}</p>}
        {result?.rows && (
          <>
            <b>
              {result.rows.filter((x) => !x.before).length} baru ·{" "}
              {result.rows.filter((x) => x.before).length} perubahan ·{" "}
              {result.errors.filter((x) => /ganda|terdaftar/.test(x)).length}{" "}
              duplikat · {result.errors.length} masalah
            </b>
            {result.errors.length ? (
              <p className="warning pre">{result.errors.join("\n")}</p>
            ) : (
              <>
                <Compare rows={result.rows} />
                <button
                  type="button"
                  className="primary"
                  onClick={() => check(true)}
                  disabled={!!busy}
                >
                  Ajukan untuk disetujui
                </button>
              </>
            )}
          </>
        )}
      </form>
    </Card>
  );
}
function Batches() {
  return (
    <>
      {d.role === "siswa" && <Import />}
      <Card title="Riwayat proses">
        <Grid
          rows={d.batches.map((b) => ({
            Proses: (
              <a className="text" href={link("registrasi", { batch: b.id })}>
                #{b.id} · {b.kind}
              </a>
            ),
            Baris: b.count,
            Berlaku: b.effective,
            Status: tag(b.state),
            Pengusul: b.actor,
          }))}
        />
      </Card>
      {d.batches
        .filter((b) => b.comparison)
        .map((b) => (
          <Card key={b.id} title={"Proses #" + b.id}>
            <p>{b.reason}</p>
            {b.reference && (
              <a className="text" href={"/berkas/batch/" + b.id}>
                Dokumen dasar
              </a>
            )}
            <Compare rows={b.comparison} />
            {d.role === "kepala" &&
              ["Menunggu persetujuan", "Tertahan"].includes(b.state) && (
                <div className="two">
                  {["approve", "reject"].map((op) => (
                    <Action
                      key={op}
                      path="batch"
                      op={op}
                      label={
                        op === "approve"
                          ? "Setujui seluruh kelompok"
                          : "Tolak kelompok"
                      }
                      values={{ id: b.id }}
                    >
                      <F name="reason" label="Alasan keputusan" />
                    </Action>
                  ))}
                </div>
              )}
          </Card>
        ))}
    </>
  );
}
function Detail({ a }) {
  const [tab, set] = useState("Identitas");
  const operation = (op, label, fields) => (
    <Action
      key={op}
      path="people"
      op={op}
      label={label}
      values={{ id: a.id, version: a.office_version }}
    >
      {fields}
      <F
        name="reason"
        label={op === "file" ? "Jenis berkas" : "Alasan atau pesan"}
      />
    </Action>
  );
  const tabs = {
    Identitas: (
      <>
        <p>
          {a.email} · {a.info.dob} · {a.info.city} · {a.standing}
        </p>
        {d.role === "siswa" && (
          <>
            <a
              className="text"
              href={link("layanan", { new: 1, student: a.id })}
            >
              Ajukan koreksi data
            </a>
            <Panel title="Aktivasi dan pemulihan">
              {operation(
                "invite",
                "Kirim ulang dan batalkan kode lama",
                <F
                  name="verified"
                  type="checkbox"
                  label="Identitas dan kanal penerima telah diverifikasi"
                />,
              )}
              {operation("cancel", "Batalkan undangan")}
            </Panel>
          </>
        )}
      </>
    ),
    "Kontak & Wali": (
      <>
        <p>
          {a.info.address} · {a.info.contact} · {a.info.guardian}
        </p>
        {d.role === "siswa" &&
          operation(
            "contact",
            "Verifikasi kontak",
            <>
              <F
                name="contact"
                type="email"
                label="Email pemulihan"
                defaultValue={a.info.contact}
              />
              <F
                name="guardian"
                label="Kontak wali"
                optional
                defaultValue={a.info.guardian}
              />
              <F
                name="verified"
                type="checkbox"
                label="Kepemilikan kontak telah diperiksa di loket"
              />
            </>,
          )}
      </>
    ),
    "Riwayat Akademik": (
      <Grid
        rows={[...a.members, ...a.past].map((x) => ({
          Semester: termName(x.term),
          Kelas: x.room,
          Wali: x.mentor,
          Mulai: x.joined,
          Akhir: x.until_day,
        }))}
      />
    ),
    Registrasi: (
      <>
        <Grid
          rows={a.registration.map((x) => ({
            Semester: termName(x.term),
            Status: x.status,
            Pesan: x.message,
            Tanggal: x.stamp,
          }))}
        />
        {d.role === "siswa" &&
          operation(
            "register",
            "Simpan status",
            <F
              name="status"
              label="Kelengkapan registrasi"
              items={[
                "Belum daftar ulang",
                "Perlu dilengkapi",
                "Terverifikasi",
              ]}
            />,
          )}
      </>
    ),
    Dokumen: (
      <>
        {a.documents.map((f) => (
          <a
            key={f.id}
            className="row"
            href={"/berkas/student/" + f.id + "?term=" + d.term}
          >
            {f.label}
          </a>
        ))}
        {d.role === "siswa" &&
          operation(
            "file",
            "Unggah",
            <F type="file" name="file" label="Berkas siswa" />,
          )}
      </>
    ),
    "Riwayat Perubahan": <Grid rows={a.history} />,
  };
  return (
    <Card
      title={a.name + " · " + a.num + " · " + a.room}
      extra={
        <a className="text" href={link(d.section)}>
          Kembali
        </a>
      }
    >
      <div className="tu-actions">
        {Object.keys(tabs).map((k) => (
          <button
            key={k}
            onClick={() => set(k)}
            className={tab === k ? "primary" : "secondary"}
          >
            {k}
          </button>
        ))}
      </div>
      {tabs[tab]}
    </Card>
  );
}
export default function People() {
  const [q, set] = useState(params.get("q") || ""),
    [status, choose] = useState(""),
    [room, pick] = useState("");
  if (d.section === "registrasi") return <Batches />;
  if (d.detail) return <Detail a={d.detail} />;
  const list = d.students.filter(
    (a) =>
      search(a.num + " " + a.name, q) &&
      (!status || a.standing === status) &&
      (!room || a.room === room),
  );
  return (
    <Card title={"Direktori · " + list.length + " siswa"} icon="users">
      <div className="tu-filter">
        <input
          aria-label="Cari siswa"
          placeholder="Nama atau nomor siswa"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <select aria-label="Status" onChange={(e) => choose(e.target.value)}>
          <option value="">Semua status</option>
          {["Aktif", "Pindah", "Lulus", "Nonaktif"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select aria-label="Kelas" onChange={(e) => pick(e.target.value)}>
          <option value="">Semua kelas</option>
          {d.rooms.map((x) => (
            <option key={x.id}>{x.room}</option>
          ))}
        </select>
      </div>
      <Grid
        empty={
          d.students.length
            ? "Tidak ada siswa yang cocok."
            : "Belum ada siswa di periode ini."
        }
        rows={list.map((a) => ({
          Nomor: a.num,
          Nama: (
            <a className="text" href={link(d.section, { student: a.id })}>
              {a.name}
            </a>
          ),
          Kelas: a.room,
          Masuk: a.entry,
          Status: a.standing,
          Registrasi: a.registration,
          Akun: tag(a.account),
          Berkas: a.files,
        }))}
      />
    </Card>
  );
}

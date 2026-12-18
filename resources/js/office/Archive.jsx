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
import { Ticket } from "./Services";
function Outgoing({ source }) {
  return (
    <Panel title={source ? "Buat balasan" : "Surat keluar umum"}>
      <Action
        path="ticket"
        op="open"
        values={{
          kind: "UMUM",
          method: "Kirim",
          ...(source ? { source } : {}),
        }}
        label="Buat tiket surat"
      >
        <F name="recipient" label="Penerima" />
        <F name="reason" type="area" label="Perihal dan maksud" />
      </Action>
    </Panel>
  );
}
export default function Archive() {
  const [q, set] = useState(params.get("q") || "");
  const [due, filter] = useState(false);
  const match = (x) => search(JSON.stringify(x), q);
  return (
    <>
      {d.role === "surat" && d.section === "surat" && (
        <Card title="Agenda surat">
          <Panel title="Catat surat masuk">
            <Action path="record" op="register" label="Masukkan ke agenda">
              <div className="tu-filter">
                {[
                  ["number", "Nomor pengirim"],
                  ["sender", "Instansi"],
                  ["date", "Tanggal surat", "date"],
                  ["received", "Diterima", "date"],
                  ["subject", "Perihal"],
                  ["nature", "Sifat"],
                  ["deadline", "Tenggat", "date"],
                  ["retention", "Tinjau retensi", "date"],
                  ["location", "Lokasi fisik"],
                  ["file", "Lampiran", "file"],
                ].map(([name, label, type]) => (
                  <F
                    key={name}
                    name={name}
                    label={label}
                    type={type}
                    optional={["location", "file"].includes(name)}
                  />
                ))}
              </div>
              <F
                name="access"
                label="Klasifikasi"
                items={["Terbatas", "Unit"]}
              />
              <F
                name="reply"
                type="checkbox"
                label="Memerlukan balasan"
                optional
              />
            </Action>
          </Panel>
          <Outgoing />
        </Card>
      )}
      <Card title="Penelusuran arsip">
        <input
          type="search"
          placeholder="Nomor, jenis, tanggal, penerima, pengirim atau perihal"
          value={q}
          onChange={(e) => set(e.target.value)}
          aria-label="Cari arsip"
        />
        <F
          label="Hanya arsip jatuh tempo untuk ditinjau"
          optional
          type="checkbox"
          onChange={(e) => filter(e.target.checked)}
        />
      </Card>
      {d.records && (
        <Card title="Surat masuk dan disposisi">
          {d.records
            .filter((x) => match(x) && (!due || x.retention <= d.today))
            .map((x) => {
              const action = (op, label, fields) => (
                <Action
                  path="record"
                  op={op}
                  values={{ id: x.id, version: x.version }}
                  label={label}
                >
                  {fields}
                  <F name="message" label="Instruksi atau hasil" />
                  <F name="file" type="file" label="Bukti" optional />
                </Action>
              );
              return (
                <Panel
                  key={x.id}
                  title={
                    "#" +
                    x.id +
                    " · " +
                    x.subject +
                    " · " +
                    x.state +
                    (x.deadline < d.today && x.state !== "Ditutup"
                      ? " · Terlambat"
                      : "")
                  }
                >
                  <p>
                    {x.number} · {x.sender} · {x.detail.date} ·{" "}
                    {x.detail.nature} · {x.access}
                  </p>
                  <p>
                    Versi {x.version} · Petugas #{x.assigned || x.actor} ·{" "}
                    {x.detail.location} · Tenggat {x.deadline} · Retensi{" "}
                    {x.retention}
                  </p>
                  {x.steps.map((s) => (
                    <p key={s.id}>
                      {s.stamp.slice(0, 16)} · {s.action} {s.body}{" "}
                      {s.attachment && (
                        <a className="text" href={"/berkas/record/" + s.id}>
                          Unduh
                        </a>
                      )}
                    </p>
                  ))}
                  {d.tickets
                    .filter((t) => t.details.record === x.id)
                    .map((t) => (
                      <b key={t.id}>
                        Balasan TU-{t.id} · {t.number} {t.state}
                      </b>
                    ))}
                  {x.state !== "Ditutup" && (
                    <>
                      {d.role === "kepala" && (
                        <>
                          {action(
                            "assign",
                            "Teruskan",
                            <>
                              <F
                                name="assigned"
                                label="Petugas persuratan"
                                items={options(d.agents)}
                              />
                              <F
                                name="deadline"
                                label="Tenggat"
                                type="date"
                                defaultValue={x.deadline}
                              />
                            </>,
                          )}
                          {x.state === "Ditindaklanjuti" &&
                            action("close", "Tutup disposisi")}
                        </>
                      )}
                      {x.assigned === d.uid && (
                        <>
                          <Outgoing source={x.id} />
                          <Panel title="Terima">
                            {action("accept", "Terima")}
                          </Panel>
                          <Panel title="Minta arahan">
                            {action("ask", "Kirim")}
                          </Panel>
                          <Panel title="Hasil">
                            {action("result", "Catat hasil")}
                          </Panel>
                        </>
                      )}
                    </>
                  )}
                </Panel>
              );
            })}
          {!d.records.length && <p>Belum ada surat masuk.</p>}
        </Card>
      )}
      <Card title="Register surat keluar">
        {d.tickets
          .filter(
            (t) =>
              d.letters[t.kind] && match(t) && (!due || t.retention <= d.today),
          )
          .map((t) => (
            <Panel
              title={
                (t.number || "TU-" + t.id) +
                " · " +
                d.letters[t.kind] +
                " · " +
                t.state
              }
              key={t.id}
            >
              <Ticket t={t} />
            </Panel>
          ))}
      </Card>
    </>
  );
}
export function Announcements() {
  const [preview, set] = useState(null),
    [err, fail] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e) {
    e.preventDefault();
    wait(true);
    fail("");
    const f = e.currentTarget;
    try {
      const v = await api(
        "notice",
        { op: preview ? "send" : "preview", token: preview?.token },
        f,
      );
      if (v.reload) location.reload();
      else
        set({
          ...v,
          body: f.elements.body.value,
          title: f.elements.namedItem("title").value,
        });
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="two">
      <Card title="Pengumuman internal">
        <form className="stack" onSubmit={submit} onChange={() => set(null)}>
          <F
            name="target"
            label="Sasaran"
            items={["Kelas", "Tingkat", "Sekolah", "Siswa"]}
          />
          <F
            name="audience"
            label="Kode kelas, tingkat, atau nomor siswa dipisah koma"
            optional
          />
          <F name="title" label="Judul" />
          <F name="body" label="Pesan" type="area" />
          <F name="file" label="Lampiran internal" type="file" optional />
          <F
            name="publish"
            label={"Terbit · " + d.zone}
            type="datetime-local"
          />
          <F name="expires" label="Berakhir" type="datetime-local" optional />
          <F
            name="priority"
            label="Prioritas 0–9, tertinggi disematkan"
            type="number"
            defaultValue="0"
          />
          {err && (
            <p role="alert" className="warning">
              {err}
            </p>
          )}
          {preview && (
            <div>
              <strong>
                {preview.count} penerima unik · {preview.title}
              </strong>
              <p>{preview.body}</p>
            </div>
          )}
          <button disabled={busy} className="primary">
            {preview ? "Kirim" : "Pratinjau penerima"}
          </button>
        </form>
      </Card>
      <Card title="Riwayat pengiriman">
        {d.notices.map((n) => (
          <Panel key={n.id} title={n.title + " · " + n.state}>
            <p>
              {n.target} · {n.publish}
            </p>
            {["withdraw", "archive"].map((op) => (
              <Action
                key={op}
                path="notice"
                op={op}
                values={{ id: n.id }}
                label={op === "withdraw" ? "Tarik" : "Arsipkan"}
                btn="secondary"
              />
            ))}
          </Panel>
        ))}
      </Card>
    </div>
  );
}

import React, { useState } from "react";
import { data as d, Form, Field, Icon, send } from "../ui";
export const params = new URLSearchParams(location.search);
export const labels = {
  dashboard: "Dashboard",
  layanan: "Layanan Siswa",
  siswa: "Data Siswa",
  akun: "Akun Murid",
  registrasi: "Registrasi & Mutasi",
  jadwal: "Kelas & Jadwal",
  surat: "Persuratan",
  arsip: "Arsip",
  pengumuman: "Pengumuman",
  konten: "Berita & Konten",
  laporan: "Laporan",
  staf: "Penugasan",
  audit: "Log aktivitas",
  saya: "Akun Saya",
};
export const link = (p, extra = {}) =>
  "/staf/tu/" + p + "?" + new URLSearchParams({ term: d.term, ...extra });
export const termName = (id) =>
  d.terms?.find((t) => t.id === id)?.label || "Semua periode";
export const roleName = (k) =>
  ({ sistem: "Admin sistem", guru: "Guru", ...d.duties })[k] || k;
export const options = (rows, key = "name", value = "id") =>
  (rows || []).map((o) => [o[value], o[key]]);
export const search = (item, q = params.get("q")) =>
  !q || String(item).toLowerCase().includes(q.trim().toLowerCase());
export function tag(s) {
  const type = [
    "Aktif",
    "Selesai",
    "Terbit",
    "Terlaksana",
    "Terverifikasi",
  ].includes(s)
    ? "ok"
    : /Gagal|Ditolak|Terlambat|Dicabut|penuh|Tertahan|Belum/.test(s)
      ? "bad"
      : "pending";
  return (
    <span className={"tu-tag " + type}>
      <Icon
        name={
          type === "ok"
            ? "circle-check"
            : type === "bad"
              ? "circle-alert"
              : "clock"
        }
      />
      {s}
    </span>
  );
}
export function Panel({ title, children, open = false }) {
  return (
    <details className="tu-panel" open={open || undefined}>
      <summary>
        {title}
        <Icon name="chevron-down" />
      </summary>
      <div>{children}</div>
    </details>
  );
}
export function F({
  name,
  label,
  items,
  type = "text",
  optional = false,
  ...props
}) {
  return (
    <Field
      label={label}
      name={name}
      type={type}
      options={items}
      optional={optional}
      {...props}
    />
  );
}
export function Action({
  path,
  op,
  values = {},
  label = "Simpan",
  children,
  btn = "primary",
  ...props
}) {
  return (
    <Form
      action={"/tu/" + path}
      params={{ term: d.term ?? "", ...(op ? { op } : {}), ...values }}
      label={label}
      btn={btn}
      {...props}
    >
      {children}
    </Form>
  );
}
export async function api(path, fields, form = null) {
  const body = form ? new FormData(form) : new FormData();
  for (const [k, v] of Object.entries({ term: d.term, ...fields }))
    body.set(k, v ?? "");
  return send("/tu/" + path, body);
}
export function Grid({ rows = [], empty = "Belum ada data.", limit = 40 }) {
  const [index, setIndex] = useState(0);
  if (!rows.length) return <p className="empty">{empty}</p>;
  const head = Object.keys(rows[0]),
    start = index >= rows.length ? 0 : index;
  return (
    <>
      <div className="scroll tu-grid">
        <table>
          <thead>
            <tr>
              {head.map((k) => (
                <th key={k}>{k.replaceAll("_", " ")}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + limit).map((r, i) => (
              <tr key={i}>
                {head.map((k) => (
                  <td key={k} data-label={k}>
                    {r[k] ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <div className="tu-actions">
          <button
            className="secondary"
            disabled={!start}
            onClick={() => setIndex(start - limit)}
          >
            Sebelumnya
          </button>
          {start + 1}–{Math.min(start + limit, rows.length)} dari {rows.length}
          <button
            className="secondary"
            disabled={start + limit >= rows.length}
            onClick={() => setIndex(start + limit)}
          >
            Berikutnya
          </button>
        </div>
      )}
    </>
  );
}
export async function SaveFile(name, rows, meta = []) {
  const { default: write } = await import("write-excel-file/browser");
  const data = [...meta, ...rows].map((row) =>
    row.map((value) => ({
      value: String(value ?? ""),
      type: String,
      format: "@",
    })),
  );
  await write(data).toFile(name + ".xlsx");
}

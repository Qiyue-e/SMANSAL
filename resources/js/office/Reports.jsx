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
export default function Reports() {
  const [kind, pick] = useState(Object.keys(d.reports)[0]),
    [room, select] = useState(""),
    [status, set] = useState(""),
    [message, show] = useState(""),
    [stamp, time] = useState("");
  const source = d.reports[kind] || [],
    rows = source.filter(
      (x) => (!room || x.kelas === room) && (!status || x.status === status),
    ),
    values = (k) => [...new Set(source.map((x) => x[k]).filter(Boolean))];
  const info = [
    kind,
    termName(d.term),
    room || "Semua kelas",
    status || "Semua status",
    d.name,
  ];
  async function exportData(format) {
    try {
      show("Menyiapkan " + rows.length + " baris…");
      const r = await api("report", { format, kind, room, status });
      if (!r.rows.length) throw Error("Tidak ada data.");
      time(r.stamp);
      if (format === "xlsx")
        await SaveFile(
          "Laporan-" + kind,
          [Object.keys(r.rows[0]), ...r.rows.map(Object.values)],
          [[...info, r.stamp]],
        );
      else {
        if (JSON.stringify(r.rows) !== JSON.stringify(rows))
          throw Error("Data telah berubah. Muat ulang lebih dahulu.");
        setTimeout(() => window.print(), 100);
      }
      show("Siap · " + r.rows.length + " baris");
    } catch (e) {
      show(e.message);
    }
  }
  return (
    <Card title="Laporan operasional">
      <div className="tu-actions noprint">
        {Object.keys(d.reports).map((k) => (
          <button
            key={k}
            className={kind === k ? "primary" : "secondary"}
            onClick={() => {
              pick(k);
              select("");
              set("");
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="tu-filter noprint">
        <F
          label="Kelas"
          value={room}
          onChange={(e) => select(e.target.value)}
          items={[["", "Semua"], ...values("kelas")]}
        />
        <F
          label="Status"
          value={status}
          onChange={(e) => set(e.target.value)}
          items={[["", "Semua"], ...values("status")]}
        />
      </div>
      <h3>
        {info.join(" · ")} · {stamp}
      </h3>
      <div className="tu-actions noprint">
        {values("status").map((v) => (
          <button className="secondary" key={v} onClick={() => set(v)}>
            {v} ·{" "}
            {
              source.filter(
                (s) => s.status === v && (!room || s.kelas === room),
              ).length
            }
          </button>
        ))}
      </div>
      <p>{rows.length} baris</p>
      <Grid rows={rows} limit={rows.length || 1} />
      <div className="tu-actions noprint">
        <button className="primary" onClick={() => exportData("xlsx")}>
          Ekspor XLSX
        </button>
        <button className="secondary" onClick={() => exportData("pdf")}>
          Cetak PDF
        </button>
        <span role="status">{message}</span>
      </div>
    </Card>
  );
}

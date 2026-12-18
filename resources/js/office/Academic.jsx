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
function Draft({ s, c }) {
  return (
    <Panel
      title={s ? "Ubah draf #" + s.id : "Buat jadwal mingguan"}
      open={params.has("new") && !s}
    >
      <Action
        path="academic"
        op="draft"
        label="Simpan draf"
        values={{
          course: c.id,
          ...(s ? { version: s.version, id: s.id } : {}),
        }}
      >
        <div className="tu-filter">
          <F
            name="first_day"
            type="date"
            label="Pertemuan pertama"
            defaultValue={s?.first_day || d.today}
          />
          <F
            type="date"
            name="last_day"
            label="Ulangi tiap minggu sampai"
            defaultValue={s?.last_day || d.today}
          />
          <Times x={s} />
        </div>
        <F name="topic" label="Topik" defaultValue={s?.topic} />
      </Action>
    </Panel>
  );
}
function Times({ x }) {
  return (
    <>
      <F
        type="time"
        name="starts"
        label="Mulai"
        defaultValue={x?.starts.slice(0, 5)}
      />
      <F
        type="time"
        name="ends"
        label="Selesai"
        defaultValue={x?.ends.slice(0, 5)}
      />
      <F
        name="place"
        list="rooms"
        label="Ruang atau tautan"
        defaultValue={x?.place}
      />
    </>
  );
}
function Edit({ l, c }) {
  const [range, set] = useState("one"),
    [end, until] = useState(l.day),
    [op, choose] = useState("change");
  const count =
    range === "one" || !l.series
      ? 1
      : d.lessons.filter(
          (x) =>
            x.series === l.series &&
            x.state === "Terjadwal" &&
            x.day >= l.day &&
            (range === "since" || x.day <= end),
        ).length;
  return (
    <Panel title="Ubah atau batalkan">
      <Action
        path="academic"
        op={op}
        values={{
          course: c.id,
          id: l.id,
          old_start: l.starts.slice(0, 5),
          old_place: l.place,
          count,
          range,
          end,
        }}
        label="Terapkan perubahan"
      >
        <F
          label="Tindakan"
          items={[
            ["change", "Ubah"],
            ["cancel", "Batalkan"],
          ]}
          onChange={(e) => choose(e.target.value)}
        />
        <F
          label="Cakupan"
          items={[
            ["one", "Pertemuan ini"],
            ["period", "Rentang tanggal"],
            ["since", "Ini dan seterusnya"],
          ]}
          onChange={(e) => set(e.target.value)}
        />
        {range === "period" && (
          <F
            type="date"
            min={l.day}
            value={end}
            label="Sampai"
            onChange={(e) => until(e.target.value)}
          />
        )}
        {op === "change" && <Times x={l} />}
        <F name="reason" label="Alasan" />
        <small>
          {count} sesi · hingga {c.students} siswa terdampak
        </small>
      </Action>
    </Panel>
  );
}
export default function Academic() {
  const [course, pick] = useState(
      Number(params.get("course")) || d.courses[0]?.id,
    ),
    [week, set] = useState("");
  const c = d.courses.find((x) => x.id === course),
    active = d.terms.find((t) => t.id === d.term),
    write = d.role === "akademik";
  const period = active?.state;
  return (
    <>
      <Card title={termName(d.term)} extra={tag(period || "Belum ada periode")}>
        {write && (
          <div className="two">
            <Panel title="Tambah semester">
              <Action path="academic" op="term">
                <F
                  name="label"
                  label="Tahun ajaran dan semester"
                  placeholder="2027/2028 Gasal"
                />
                <F name="starts" type="date" label="Mulai" />
              </Action>
            </Panel>
            <Panel title="Libur, JP dan ruang">
              <Grid rows={d.settings} />
              <Action path="academic" op="setting">
                <F name="kind" label="Jenis" items={["Libur", "JP", "Ruang"]} />
                <F name="label" label="Nama atau tanggal YYYY-MM-DD" />
                <F name="detail" label="Keterangan atau rentang jam" optional />
              </Action>
            </Panel>
            <Panel title="Atur rombel">
              <Grid rows={d.rooms} />
              <Action path="academic" op="room">
                <F label="Tingkat" name="level" />
                <F name="room" label="Nama kelas" />
                <F type="number" name="capacity" label="Kapasitas" />
                <F name="mentor" label="Wali kelas" />
              </Action>
            </Panel>
            <Panel title="Tugaskan guru">
              <Action path="academic" op="course">
                <F
                  name="room"
                  label="Kelas"
                  items={options(d.rooms, "room", "room")}
                />
                <F name="name" label="Mata pelajaran" />
                <F name="code" label="Kode" />
                <F name="owner" label="Guru" items={options(d.teachers)} />
              </Action>
            </Panel>
          </div>
        )}
        {active && (
          <Panel
            title={
              "Status semester · " +
              (active.certified_by ? "Disahkan" : "Belum disahkan")
            }
          >
            <Action
              path="academic"
              label="Ubah status"
              op={write ? undefined : "certify"}
            >
              <F
                name="op"
                label="Tindakan"
                items={
                  write
                    ? period === "Terkunci"
                      ? [["unlock", "Buka kembali"]]
                      : [
                          ["activate", "Aktifkan"],
                          ["lock", "Kunci"],
                        ]
                    : [["certify", "Sahkan dan kunci"]]
                }
              />
              <F name="reason" label="Alasan" />
            </Action>
          </Panel>
        )}
      </Card>
      <Card title="Pemantauan akademik">
        <Grid
          rows={d.courses.map((x) => ({
            Kelas: x.room,
            Pelajaran: (
              <button className="text" onClick={() => pick(x.id)}>
                {x.name}
              </button>
            ),
            Pertemuan: x.done,
            Jurnal: x.journals,
            Presensi_kurang: x.missing,
            Nilai_kurang: x.ungraded,
          }))}
        />
      </Card>
      {write && c && (
        <Card title="Penyusunan jadwal">
          <F
            label="Kelas dan pelajaran"
            value={c.id}
            items={d.courses.map((x) => [
              x.id,
              x.room + " · " + x.name + " · " + x.teacher,
            ])}
            onChange={(e) => pick(Number(e.target.value))}
          />
          <div key={c.id}>
            <datalist id="rooms">
              {d.settings
                .filter((x) => x.kind === "Ruang")
                .map((x) => (
                  <option key={x.id} value={x.label} />
                ))}
            </datalist>
            <Panel title="Ingatkan guru">
              <p>
                {c.teacher} · Terakhir {c.reminder || "belum pernah"}
              </p>
              <Action
                path="academic"
                op="remind"
                label="Kirim"
                values={{ course: c.id }}
              >
                <F
                  name="message"
                  type="area"
                  label="Pratinjau pesan"
                  defaultValue={
                    "Mohon periksa kelengkapan jurnal, presensi dan nilai " +
                    c.name +
                    " kelas " +
                    c.room +
                    "."
                  }
                />
              </Action>
            </Panel>
            <Draft c={c} />
            {d.drafts
              .filter((s) => s.course === c.id)
              .map((s) => (
                <div className="tu-line" key={s.id}>
                  <b>
                    {s.topic} · {s.starts}–{s.ends} · {s.place}
                  </b>
                  <p>{s.days.join(" · ")}</p>
                  {s.conflicts.map((x) => (
                    <a key={x.id} className="warning" href={"#lesson-" + x.id}>
                      Bentrok · {x.name} {x.room} · {x.teacher} · {x.place}{" "}
                      {x.day} {x.starts}
                    </a>
                  ))}
                  <Draft c={c} s={s} />
                  {!s.conflicts.length && (
                    <Action
                      path="academic"
                      op="publish"
                      label="Terbitkan jadwal"
                      values={{ id: s.id, version: s.version, course: c.id }}
                    />
                  )}
                </div>
              ))}
          </div>
        </Card>
      )}
      <Card title="Agenda mingguan">
        <F
          label="Tujuh hari mulai"
          type="date"
          optional
          onChange={(e) => set(e.target.value)}
        />
        <div className="tu-filter">
          {d.lessons
            .filter(
              (l) =>
                !week ||
                (l.day >= week &&
                  Date.parse(l.day) < Date.parse(week) + 604800000),
            )
            .map((l) => {
              const x = d.courses.find((y) => y.id === l.course);
              return (
                <section id={"lesson-" + l.id} key={l.id} className="tu-line">
                  <small>
                    {l.day} · {l.starts.slice(0, 5)}–{l.ends.slice(0, 5)}
                  </small>
                  <b>
                    {x.name} · {x.room}
                  </b>
                  <p>
                    {l.place} · {x.teacher}
                  </p>
                  {tag(l.state)}
                  {write && l.state === "Terjadwal" && <Edit l={l} c={x} />}
                </section>
              );
            })}
        </div>
      </Card>
    </>
  );
}

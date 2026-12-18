import React, { useState } from "react";
import {
  data as d,
  Brand,
  Logout,
  Card,
  Form,
  ChangePassword,
  Field,
} from "./ui";
import { fields, labels, options, tanggal } from "./data";

function Save({ action, label = "Simpan", ...props }) {
  return <Form action={"/kelola/" + action} label={label} {...props} />;
}
function Room({ mentor = false }) {
  return (
    <>
      <Field
        label="Semester"
        name="term"
        options={d.terms.map((t) => [t.id, t.label])}
      />
      <Field label="Kelas" name="room" placeholder="Misalnya XI-2" />
      {mentor && <Field label="Wali kelas" name="mentor" />}
    </>
  );
}
function Enrollment() {
  const [search, setSearch] = useState("");
  return (
    <>
      <div className="two">
        <Card title="Tambah siswa" icon="user-round">
          {!d.terms.length ? (
            <p>Buat semester terlebih dahulu.</p>
          ) : (
            <Save action="student" label="Daftarkan siswa">
              <Field name="name" label="Nama lengkap" />
              <Field
                name="num"
                label="Nomor siswa"
                inputMode="numeric"
                pattern="[0-9]{4,24}"
              />
              <Field name="email" type="email" label="Email sekolah" />
              <Room mentor />
            </Save>
          )}
        </Card>
        <div className="columnstack">
          <Card title="Semester baru" icon="calendar-days">
            <Save action="term">
              <Field
                name="label"
                label="Nama semester"
                placeholder="2026/2027 Gasal"
              />
              <Field type="date" name="starts" label="Tanggal mulai" />
            </Save>
          </Card>
          {d.people.length > 0 && (
            <Card title="Daftarkan ke semester berikutnya">
              <Save action="enroll">
                <Field
                  name="student"
                  label="Murid"
                  options={d.people
                    .filter((p) => p.active)
                    .map((p) => [p.id, p.num + " · " + p.name])}
                />
                <Room mentor />
              </Save>
            </Card>
          )}
        </div>
      </div>
      <Card title="Akun murid" icon="users">
        <p>
          Verifikasi identitas sebelum memberikan kode aktivasi atau pemulihan.
        </p>
        <input
          type="search"
          aria-label="Cari siswa"
          placeholder="Cari nama atau nomor"
          onChange={(e) => setSearch(e.target.value.toLowerCase())}
        />
        {d.people
          .filter((p) => (p.num + " " + p.name).toLowerCase().includes(search))
          .map((p) => (
            <div key={p.id} className="record">
              <b>
                {p.name} · {p.num}
              </b>
              {p.active && (
                <Save
                  action="code"
                  label="Buat kode"
                  btn="secondary"
                  params={{ student: p.id }}
                />
              )}
              <Save
                action="switch"
                label={p.active ? "Nonaktifkan" : "Aktifkan"}
                btn="text"
                params={{ student: p.id }}
              />
            </div>
          ))}
      </Card>
    </>
  );
}

function Review() {
  return (
    <Card title="Koreksi menunggu persetujuan" icon="clipboard-list">
      {!d.requests.length && <p>Belum ada pengajuan.</p>}
      {d.requests.map((r) => {
        const lesson = d.lessons.find((l) => l.id === r.lesson);
        return (
          <div key={r.id} className="record">
            <div>
              <b>
                {d.people.find((p) => p.id === r.student)?.name} ·{" "}
                {lesson ? lesson.topic + " " + lesson.day : r.field}
              </b>
              <p>Usulan {r.proposed}</p>
              <small>{r.reason}</small>
            </div>
            <Save action="review" label="Kirim tanggapan" params={{ id: r.id }}>
              <Field
                name="decision"
                label="Keputusan"
                options={[
                  ["", "Pilih keputusan"],
                  ["accept", "Setujui"],
                  ["reject", "Tolak"],
                ]}
              />
              <Field label="Tanggapan" name="answer" />
            </Save>
          </div>
        );
      })}
    </Card>
  );
}

function Academic() {
  const course =
    d.courses.find(
      (c) => c.id === Number(new URLSearchParams(location.search).get("kelas")),
    ) || d.courses[0];
  const [lessonId, setLesson] = useState(null);
  const lessons = d.lessons.filter((l) => l.course === course?.id);
  const selected = lessons.find((l) => l.id === lessonId) || lessons[0];
  const roster = d.students.filter(
    (s) => s.term === course?.term && s.room === course.room,
  );
  return (
    <>
      {d.role === "admin" && (
        <Card title="Kelola kelas" icon="book-open">
          {!d.terms.length ? (
            <a href="?tab=Murid" className="text">
              Buat semester terlebih dahulu
            </a>
          ) : (
            <div className="two">
              <details>
                <summary>Tambah mata pelajaran</summary>
                <Save action="course">
                  <Room />
                  <Field name="code" label="Kode mapel" />
                  <Field name="name" label="Nama pelajaran" />
                  <Field name="teacher" label="Nama guru" />
                  <Field
                    name="owner"
                    label="Akun pengampu"
                    options={[
                      ["", "Dikelola admin"],
                      ...d.teachers.map((t) => [t.id, t.email]),
                    ]}
                    optional
                  />
                </Save>
              </details>
              <details>
                <summary>Kirim pengumuman kelas</summary>
                <Save action="news">
                  <Room />
                  <Field label="Judul" name="title" />
                  <Field label="Pesan" type="area" name="body" />
                </Save>
              </details>
            </div>
          )}
        </Card>
      )}
      {!course ? (
        <p>Belum ada mata pelajaran yang ditugaskan.</p>
      ) : (
        <>
          <Card title="Pengajaran" icon="presentation">
            <Field
              name="course"
              label="Pilih kelas dan pelajaran"
              value={course.id}
              options={d.courses.map((c) => [
                c.id,
                [
                  d.terms.find((t) => t.id === c.term)?.label,
                  c.room,
                  c.name,
                ].join(" · "),
              ])}
              onChange={(e) =>
                location.assign("?tab=Akademik&kelas=" + e.target.value)
              }
            />
          </Card>
          <div className="two">
            <Card title="Jadwalkan pertemuan" icon="calendar-days">
              <Save
                action="lesson"
                label="Tambah pertemuan"
                params={{ course: course.id }}
              >
                <Field type="date" label="Tanggal" name="day" />
                <div className="two">
                  <Field label="Mulai" name="starts" type="time" />
                  <Field label="Selesai" name="ends" type="time" />
                </div>
                <Field label="Ruang" name="place" />
                <Field label="Topik" name="topic" />
                <Field label="Materi" name="module" type="area" optional />
                <Field
                  name="file"
                  type="file"
                  accept=".pdf"
                  label="Modul PDF hingga 5 MB"
                  optional
                />
              </Save>
            </Card>
            <Card title="Presensi" icon="calendar-check">
              {selected ? (
                <>
                  <Field
                    label="Pertemuan"
                    name="lesson"
                    value={selected.id}
                    options={lessons.map((l) => [
                      l.id,
                      tanggal(l.day) + " · " + l.topic + " · " + l.state,
                    ])}
                    onChange={(e) => setLesson(Number(e.target.value))}
                  />
                  {selected.state === "Terjadwal" && (
                    <Save
                      action="finish"
                      label="Simpan status"
                      params={{ course: course.id, lesson: selected.id }}
                    >
                      <Field
                        name="state"
                        label="Status"
                        options={[
                          ["", "Pilih status"],
                          "Terlaksana",
                          "Dibatalkan",
                        ]}
                      />
                    </Save>
                  )}
                  {selected.state === "Terlaksana" &&
                    roster.map((p) => (
                      <Save
                        key={p.id + "-" + selected.id}
                        className="record"
                        params={{
                          course: course.id,
                          student: p.id,
                          lesson: selected.id,
                        }}
                        action="attendance"
                        btn="secondary"
                      >
                        <Field
                          label={p.name + " · " + p.num}
                          name="status"
                          defaultValue={
                            d.attendance.find(
                              (a) =>
                                a.student === p.id && a.lesson === selected.id,
                            )?.status || ""
                          }
                          options={[
                            ["", "Pilih status"],
                            "Hadir",
                            "Izin",
                            "Sakit",
                            "Alpa",
                          ]}
                        />
                      </Save>
                    ))}
                </>
              ) : (
                <p>Belum ada pertemuan.</p>
              )}
            </Card>
          </div>
          <Card title="Nilai akhir" icon="graduation-cap">
            {!roster.length && <p>Belum ada siswa terdaftar di kelas ini.</p>}
            {roster.map((p) => (
              <Save
                action="grade"
                className="record"
                key={p.id}
                params={{ course: course.id, student: p.id }}
                btn="secondary"
              >
                <Field
                  name="score"
                  label={p.name + " · " + p.num}
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  defaultValue={
                    d.marks.find(
                      (m) => m.course === course.id && m.student === p.id,
                    )?.score ?? ""
                  }
                />
              </Save>
            ))}
          </Card>
        </>
      )}
    </>
  );
}

function Editor() {
  const [row, setRow] = useState(null),
    [kind, setKind] = useState("Berita");
  return (
    <div className="two">
      <Card title={row ? "Buat revisi" : "Konten baru"} icon="pencil">
        <Field
          name="kind"
          label="Jenis konten"
          options={Object.keys(fields)}
          value={kind}
          onChange={(e) => {
            setRow(null);
            setKind(e.target.value);
          }}
        />
        <Save
          action="draft"
          key={row?.id || kind}
          params={{ kind }}
          label="Simpan draf"
        >
          <Field
            name="slug"
            label="Alamat singkat"
            pattern="[a-z0-9\-]+"
            defaultValue={row?.slug || (kind === "Identitas" ? "sekolah" : "")}
            readOnly={!!row || kind === "Identitas"}
          />
          {fields[kind].map((k) => (
            <Field
              key={k}
              name={"data[" + k + "]"}
              label={labels[k] || k}
              options={options[k]}
              type={
                ["date", "verified"].includes(k)
                  ? "date"
                  : ["start", "end"].includes(k)
                    ? "datetime-local"
                    : [
                          "body",
                          "intro",
                          "mission",
                          "greeting",
                          "history",
                          "requirements",
                          "steps",
                          "nav",
                          "faq",
                          "privacy",
                        ].includes(k)
                      ? "area"
                      : "text"
              }
              optional={k !== "title"}
              defaultValue={row?.data[k] ?? options[k]?.[0] ?? ""}
            />
          ))}
        </Save>
      </Card>
      <Card title="Riwayat konten" icon="files">
        <button
          className="secondary"
          onClick={() => {
            setRow(null);
            setKind("Berita");
          }}
        >
          Konten baru
        </button>
        {d.revisions.map((r) => (
          <div className="record" key={r.id}>
            <div>
              <small>
                {r.kind} · {r.state}
              </small>
              <b>{r.data.title}</b>
            </div>
            <button
              className="text"
              onClick={() => {
                setRow(r);
                setKind(r.kind);
                window.scrollTo(0, 0);
              }}
            >
              Buka
            </button>
            {r.state === "Draf" && (
              <Save action="publish" params={{ id: r.id }} label="Terbitkan" />
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}

export default function Staff() {
  const tabs = {
    Akademik: Academic,
    ...(d.role === "admin"
      ? { Murid: Enrollment, Koreksi: Review, Konten: Editor }
      : {}),
    Password: ChangePassword,
  };
  const tab = new URLSearchParams(location.search).get("tab");
  const Page = Object.hasOwn(tabs, tab) ? tabs[tab] : Academic;
  return (
    <>
      <header className="bar">
        <Brand staff />
        <a href="/">Website Sekolah</a>
        <Logout />
      </header>
      <main className="manage">
        <nav className="tabs">
          {Object.keys(tabs).map((k) => (
            <a
              key={k}
              href={"?tab=" + k}
              className={Page === tabs[k] ? "selected" : ""}
            >
              {k}
            </a>
          ))}
        </nav>
        <Page />
      </main>
    </>
  );
}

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
            <Card title="Jurnal dan materi" icon="book-open">
              {selected?.state === "Terlaksana" ? (
                <Save
                  key={selected.id}
                  action="journal"
                  params={{ course: course.id, lesson: selected.id }}
                  label="Terbitkan jurnal"
                >
                  <Field
                    label="Jurnal"
                    name="journal"
                    type="area"
                    defaultValue={selected.journal || ""}
                  />
                  <Field
                    label="Materi"
                    name="module"
                    type="area"
                    optional
                    defaultValue={selected.module || ""}
                  />
                  <Field
                    label="Modul PDF"
                    name="file"
                    type="file"
                    accept=".pdf"
                    optional
                  />
                </Save>
              ) : (
                <p>
                  Pilih pertemuan yang sudah terlaksana untuk mengisi jurnal.
                </p>
              )}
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

export default function Staff() {
  const tabs = {
    Akademik: Academic,
    Password: ChangePassword,
  };
  const tab = new URLSearchParams(location.search).get("tab");
  const Page = Object.hasOwn(tabs, tab) ? tabs[tab] : Academic;
  return (
    <>
      <header className="bar">
        <Brand staff />
        <a href="/staf/tu">Tata Usaha</a>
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

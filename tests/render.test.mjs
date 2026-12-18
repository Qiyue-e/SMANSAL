import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const rows = JSON.parse(
  readFileSync("database/seeders/school.json", "utf8"),
).map(([slug, kind, data]) => ({ slug, kind, data, edited: Date.now() }));
const students = {
  school: "Sekolah Uji",
  name: "Siswa Uji",
  role: "student",
  today: "2026-12-18",
  clock: "10:00:00",
  profile: {},
  terms: [{ id: 1, label: "Gasal", room: "XI", starts: "2026-07-01" }],
  courses: [
    {
      id: 1,
      name: "Matematika",
      code: "MAT",
      term: 1,
      teacher: "Guru",
      score: 85,
      room: "XI",
    },
  ],
  lessons: [
    {
      id: 1,
      day: "2026-12-19",
      course: 1,
      starts: "10:00:00",
      ends: "11:00:00",
      state: "Terjadwal",
      topic: "Uji",
    },
  ],
  news: [],
  requests: [],
};
const admin = {
  ...students,
  role: "admin",
  people: [],
  students: [],
  marks: [],
  teachers: [],
  attendance: [],
  revisions: rows.map((r, id) => ({ ...r, id })),
};
test("Render React dengan data uji dan periksa halaman sekolah", async () => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { view } = await vite.ssrLoadModule("/resources/js/portal.ts");
    for (const route of [
      "/",
      "/profil",
      "/program",
      "/program/sains",
      "/informasi",
      "/penerimaan",
      "/kontak",
      "/privasi",
      "/cari?q=sekolah",
    ]) {
      const page = view(new URL(route, "https://example.org"), rows, {});
      assert.equal(page.code, 200, route);
      assert.match(page.html, /Portal Murid/);
    }
    const unsafe = view(
      new URL("https://example.org/cari?q=%3Cscript%3E"),
      rows,
      {},
    );
    assert.ok(!unsafe.html.includes("<script>"));
    for (const [component, path, data, expected] of [
      [
        "Login",
        "/murid/masuk",
        { school: "Uji", demo: true },
        /Coba akun demo/,
      ],
      [
        "Login",
        "/murid/masuk?mode=aktivasi",
        { school: "Uji" },
        /Kode sekali pakai/,
      ],
      ["Student", "/murid", students, /Pelajaran Berikutnya/],
      ["Student", "/murid/jadwal", students, /Detail kelas/],
      ["Student", "/murid/jadwal/1", students, /Kehadiran/],
      ["Student", "/murid/profil", students, /Profil Siswa/],
      [
        "Student",
        "/murid/layanan",
        {
          ...students,
          tickets: [],
          letters: { SKA: "Surat aktif" },
          registrations: [],
        },
        /Tiket Saya/,
      ],
      ["Staff", "/akademik", { ...admin, role: "teacher" }, /Tata Usaha/],
      ...Object.entries({
        jadwal: "akademik",
        registrasi: "siswa",
        layanan: "surat",
        pengumuman: "siswa",
        konten: "editor",
        laporan: "kepala",
        arsip: "pengesah",
      }).map(([section, role]) => [
        "office/Office",
        "/staf/tu/" + section,
        {
          ...admin,
          section,
          role,
          roles: [role],
          scope: ["*"],
          menu: [section],
          reports: {},
          term: 1,
          duties: {},
          assets: [],
          taxonomy: [],
          history: [],
          headlines: [],
          authors: [],
          tickets: [],
          batches: [],
          drafts: [],
          letters: { SKA: "Surat aktif" },
          messages: [],
          rooms: [],
          notices: [],
          settings: [],
        },
        /Tata Usaha/,
      ]),
      ["Student", "/murid/hasil-studi", students, /85,00/],
      ...["dashboard", "staf", "audit"].map((section) => [
        "office/Office",
        "/staf/tu/" + section,
        {
          ...admin,
          role: "sistem",
          roles: ["sistem"],
          scope: ["*"],
          menu: ["dashboard", "staf", "audit"],
          section,
          staff: [],
          mandates: [],
          audit: [],
          messages: [],
          duties: {},
          term: 1,
        },
        section === "staf" ? /Kirim undangan/ : /Tata Usaha/,
      ]),
    ]) {
      globalThis.location = new URL(path, "https://example.org");
      globalThis.document = {
        getElementById: () => ({ textContent: JSON.stringify(data) }),
      };
      vite.moduleGraph.invalidateAll();
      const { default: Page } = await vite.ssrLoadModule(
        "/resources/js/" + component + ".jsx",
      );
      const markup = renderToStaticMarkup(React.createElement(Page));
      assert.match(markup, expected, path);
      if (component === "Login") {
        assert.match(markup, /class="loginbox"/);
        assert.doesNotMatch(markup, /<aside/);
      }
    }
  } finally {
    await vite.close();
    delete globalThis.location;
    delete globalThis.document;
  }
});

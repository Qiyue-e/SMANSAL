import test from "node:test";
import assert from "node:assert/strict";
import { percent, summary, shift, monday } from "../resources/js/study.js";
test("Nilai nol dan nilai yang belum tersedia dibedakan", () => {
  assert.deepEqual(summary([{ score: 0 }, { score: null }]), {
    average: 0,
    final: false,
  });
  assert.deepEqual(summary([{ score: 90 }, { score: 80 }]), {
    average: 85,
    final: true,
  });
  assert.deepEqual(summary([]), { average: null, final: false });
});
test("Hanya pertemuan terlaksana yang memiliki presensi dihitung", () => {
  assert.equal(
    percent([
      { state: "Terlaksana", status: "Hadir" },
      { state: "Terlaksana", status: "Izin" },
      { state: "Terjadwal" },
      { state: "Dibatalkan", status: "Hadir" },
      { state: "Terlaksana", status: null },
    ]),
    "50%",
  );
  assert.equal(percent([]), "—");
});
test("Perpindahan minggu melewati batas tahun", () => {
  assert.equal(monday("2027-01-03"), "2026-12-28");
  assert.equal(shift("2026-12-28", 7), "2027-01-04");
});

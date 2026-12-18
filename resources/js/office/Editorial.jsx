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
import { sanitize, rich } from "../rich";
const editor = d.role === "editor";
const slugify = (v) =>
  v
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 145);
const mediaOptions = () => [
  ["", "Tanpa foto"],
  ...d.assets
    .filter((a) => a.kind === "photo")
    .map((a) => [a.id, a.description]),
];
function Preview({ x }) {
  const [mobile, set] = useState(false);
  return (
    <Panel title="Pratinjau terbatas">
      <button type="button" className="text" onClick={() => set(!mobile)}>
        {mobile ? "Desktop" : "Ponsel"}
      </button>
      <div className="tu-preview" style={{ maxWidth: mobile ? 360 : "100%" }}>
        <small>Kartu beranda</small>
        {(x.thumb || x.cover) && (
          <img
            className="tu-cover"
            src={"/media/" + (x.thumb || x.cover)}
            style={{ objectPosition: "50% " + x.focus + "%" }}
            alt=""
          />
        )}
        <h3>{x.title}</h3>
        <p>{x.summary}</p>
        <hr />
        <small>Halaman detail</small>
        <h2>{x.title}</h2>
        <p>
          {x.byline} · {x.category}
        </p>
        {x.cover && (
          <img className="tu-cover" src={"/media/" + x.cover} alt="" />
        )}
        {x.rich ? (
          <div dangerouslySetInnerHTML={{ __html: rich(x.body, d.assets) }} />
        ) : (
          <p>{x.body}</p>
        )}
        <hr />
        <small>Berbagi</small>
        {(x.share || x.cover) && (
          <img
            className="tu-cover"
            src={"/media/" + (x.share || x.cover)}
            alt=""
          />
        )}
        <b>{x.seo || x.title}</b>
        <p>{x.description || x.summary}</p>
      </div>
    </Panel>
  );
}
function Writer({ row }) {
  const x = row?.data || {},
    ref = useRef(),
    body = useRef(),
    timer = useRef(),
    saveState = useRef({ id: row?.id, version: row?.version }),
    dirty = useRef(false),
    saving = useRef(null);
  const [conflict, compare] = useState(null);
  const [kind, setKind] = useState(row?.kind || "Berita"),
    [status, say] = useState(""),
    [preview, display] = useState(x),
    [busy, wait] = useState(false);
  useEffect(() => {
    body.current.innerHTML = x.rich ? sanitize(x.body) : "";
    if (!x.rich) body.current.textContent = x.body || "";
    function warn(e) {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    addEventListener("beforeunload", warn);
    return () => {
      removeEventListener("beforeunload", warn);
      clearTimeout(timer.current);
    };
  }, []);
  function read() {
    const values = Object.fromEntries(new FormData(ref.current));
    values.kind = kind;
    values.body = sanitize(body.current.innerHTML);
    values.slug = slugify(values.slug || values.title);
    return values;
  }
  async function save(submit = false) {
    clearTimeout(timer.current);
    if (saving.current) {
      await saving.current;
      if (!dirty.current && !submit) return;
    }
    const v = read();
    if (!v.title.trim()) {
      say("Isi judul untuk menyimpan.");
      return;
    }
    wait(true);
    say("Menyimpan…");
    const run = async () => {
      try {
        const result = await api("content", {
          op: "save",
          ...v,
          ...saveState.current,
        });
        if (result.conflict) {
          compare(result.conflict);
          say(
            "Versi berubah. Salin bagian yang diperlukan lalu buka versi terbaru.",
          );
          return;
        }
        saveState.current = { id: result.id, version: result.version };
        history.replaceState({}, "", link("konten", { edit: result.id }));
        if (JSON.stringify(read()) !== JSON.stringify(v)) {
          say("Ada perubahan baru");
          return;
        }
        dirty.current = false;
        say("Tersimpan · " + new Date().toLocaleTimeString("id-ID"));
        if (submit) {
          await api("content", { op: "submit", ...saveState.current });
          location.assign(link("konten", { state: "Ditinjau" }));
        }
      } catch (e) {
        say(e.message + " · Coba lagi dengan Simpan Draf.");
      } finally {
        wait(false);
        saving.current = null;
      }
    };
    saving.current = run();
    await saving.current;
  }
  function changed() {
    dirty.current = true;
    clearTimeout(timer.current);
    say("Perubahan belum tersimpan");
    display({ ...read(), rich: true });
    timer.current = setTimeout(() => save(), 1800);
  }
  function command(op, value) {
    body.current.focus();
    document.execCommand(op, false, value);
    changed();
  }
  const field = (name, label, type = "text", items) => (
    <F
      name={name}
      key={name}
      label={label}
      optional
      type={type}
      defaultValue={x[name] ?? ""}
      items={items}
    />
  );
  return (
    <form
      ref={ref}
      onInput={changed}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="tu-compose"
    >
      <Card
        title={row ? "Sunting revisi" : "Buat konten"}
        extra={
          <a href={link("konten")} className="text">
            Kembali
          </a>
        }
      >
        <div className="columnstack">
          {field("title", "Judul")}
          {field("summary", "Ringkasan", "area")}
          <div className="tu-actions">
            {[
              ["bold", "Tebal"],
              ["italic", "Miring"],
              ["formatBlock", "Subjudul", "h2"],
              ["formatBlock", "Paragraf", "p"],
              ["insertUnorderedList", "Daftar"],
              ["formatBlock", "Kutipan", "blockquote"],
              ["createLink", "Tautan"],
            ].map(([op, label, v]) => (
              <button
                type="button"
                className="secondary"
                key={label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (op === "createLink") {
                    v = prompt("Alamat HTTPS");
                    if (!v?.startsWith("https://")) return;
                  }
                  command(op, v);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-label="Naskah"
            aria-multiline="true"
            ref={body}
            className="tu-prose"
            onDrop={(e) => e.preventDefault()}
            onPaste={(e) => {
              e.preventDefault();
              command("insertText", e.clipboardData.getData("text/plain"));
            }}
          />
          <select
            aria-label="Sisipkan media"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value)
                command("insertText", "[media:" + e.target.value + "]");
              e.target.value = "";
            }}
          >
            <option value="">Sisipkan foto atau video</option>
            {d.assets.map((m) => (
              <option value={m.id} key={m.id}>
                {m.description}
              </option>
            ))}
          </select>
          {conflict && (
            <Card title="Perubahan bersamaan">
              <Grid
                rows={Object.keys(conflict)
                  .filter(
                    (k) =>
                      String(conflict[k] ?? "") !== String(preview[k] ?? ""),
                  )
                  .map((k) => ({
                    Kolom: k,
                    Tersimpan: String(conflict[k] ?? ""),
                    Lokal: String(preview[k] ?? ""),
                  }))}
              />
              <a
                className="text"
                href={link("konten", { edit: saveState.current.id })}
              >
                Buka versi terbaru
              </a>
            </Card>
          )}
          <Preview x={preview} />
          <div className="tu-actions">
            <button className="secondary" disabled={busy}>
              {status.includes("Coba lagi") ? "Coba Lagi" : "Simpan Draf"}
            </button>
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => save(true)}
            >
              Kirim untuk Ditinjau
            </button>
          </div>
          <p role="status">{status}</p>
        </div>
      </Card>
      <Card title="Pengaturan publikasi">
        <div className="columnstack">
          <F
            label="Jenis"
            items={["Berita", "Agenda", "Pengumuman"]}
            disabled={!!row}
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          />
          <F
            name="slug"
            label="Alamat · kosongkan untuk otomatis"
            optional
            defaultValue={row?.slug}
          />
          {field("byline", "Penulis", "text", [
            "Redaksi Sekolah",
            ...new Set(d.authors),
          ])}
          {field(
            "category",
            "Kategori",
            "text",
            d.taxonomy.filter((t) => t.kind === "Kategori").map((t) => t.label),
          )}
          {field("tags", "Tag dipisah koma")}
          {field("cover", "Foto sampul", "text", mediaOptions())}
          <F
            name="focus"
            label="Titik fokus vertikal"
            type="range"
            min="0"
            max="100"
            defaultValue={x.focus ?? 50}
          />
          {field("thumb", "Thumbnail", "text", mediaOptions())}
          {kind === "Agenda" && (
            <>
              {field("start", "Mulai kegiatan", "datetime-local")}
              {field("place", "Lokasi")}
            </>
          )}
          {kind !== "Berita" && field("end", "Berakhir", "datetime-local")}
          {field("seo", "Judul SEO")}
          {field("description", "Deskripsi berbagi")}
          {field("share", "Gambar berbagi", "text", mediaOptions())}
          {field("suggest", "Usulan terbit · " + d.zone, "datetime-local")}
          {field("feature", "Usulan unggulan mulai", "datetime-local")}
          {field("unfeature", "Sampai", "datetime-local")}
          {field("note", "Ringkasan perubahan")}
        </div>
      </Card>
    </form>
  );
}
function Review({ r }) {
  const fields = { id: r.id, version: r.version };
  const act = (op, label, extra) => (
    <Action
      path="content"
      op={op}
      values={fields}
      label={label}
      btn="secondary"
    >
      {extra}
    </Action>
  );
  const check = (
      <F
        type="checkbox"
        name="verified"
        label={
          "Sudah meninjau revisi " +
          r.version +
          ", media, tautan, akurasi dan izin"
        }
      />
    ),
    note = <F name="note" label="Catatan keputusan" />;
  const current = d.revisions.find(
    (v) => v.article === r.article && v.state === "Terbit",
  );
  return (
    <Panel title={r.data.title + " · " + r.state}>
      <p>
        {new Date(r.edited).toLocaleString("id-ID")} · {r.kind} ·{" "}
        {r.data.category} · {r.data.byline} ·{" "}
        {r.publish || r.data.suggest || "Segera"} · {r.data.feature}{" "}
        {r.data.unfeature}
      </p>
      {r.data.cover && (
        <img width="115" src={"/media/" + r.data.cover} alt="" />
      )}
      {r.note && <p>{r.note}</p>}
      {r.failure && <p className="warning">{r.failure}</p>}
      {current && current.id !== r.id && (
        <Panel title="Perbandingan dengan versi tayang">
          <Grid
            rows={Object.keys(r.data)
              .filter((k) => String(r.data[k]) !== String(current.data[k]))
              .map((k) => ({
                Kolom: k,
                Lama: String(current.data[k] ?? ""),
                Baru: String(r.data[k] ?? ""),
              }))}
          />
        </Panel>
      )}
      <Preview x={r.data} />
      {r.state === "Terbit" && (
        <a className="text" href={"/informasi/" + r.slug}>
          Lihat di Website
        </a>
      )}
      {editor &&
        r.author === d.uid &&
        ["Draf", "Perlu revisi"].includes(r.state) && (
          <>
            <a className="primary" href={link("konten", { edit: r.id })}>
              Lanjutkan menulis
            </a>
            <Panel title="Hapus draf">
              {act("trash", "Konfirmasi pindah ke Sampah")}
            </Panel>
          </>
        )}
      {editor &&
        ["Sampah", "Arsip", "Ditarik", "Terbit"].includes(r.state) &&
        act("revise", "Buat draf dari versi ini")}
      {!editor && r.author !== d.uid && (
        <>
          {["Ditinjau", "Terjadwal", "Gagal terbit"].includes(r.state) && (
            <div className="two">
              {act(
                r.state === "Gagal terbit" ? "retry" : "publish",
                r.state === "Gagal terbit" ? "Coba Lagi" : "Terbitkan sekarang",
                check,
              )}
              {act(
                "schedule",
                "Jadwalkan",
                <>
                  <F
                    name="publish"
                    label={"Terbit · " + d.zone}
                    type="datetime-local"
                    defaultValue={r.data.suggest}
                  />
                  {check}
                </>,
              )}
              {r.state === "Ditinjau"
                ? act("return", "Kembalikan", note)
                : act("unschedule", "Batalkan jadwal", note)}
            </div>
          )}
          {r.state === "Terbit" && (
            <div className="two">
              {r.kind === "Berita" &&
                act(
                  "pin",
                  "Sematkan",
                  <>
                    <F
                      type="datetime-local"
                      label="Mulai"
                      name="first"
                      defaultValue={r.data.feature}
                    />
                    <F
                      name="last"
                      label="Hingga"
                      type="datetime-local"
                      defaultValue={r.data.unfeature}
                    />
                  </>,
                )}
              {act("withdraw", "Tarik berita", note)}
              {act("archive", "Arsipkan", note)}
            </div>
          )}
        </>
      )}
      <Panel title="Riwayat revisi">
        {d.history
          .filter((h) => h.revision === r.id)
          .map((h) => (
            <Panel
              key={h.id}
              title={
                h.stamp.slice(0, 16) + " · " + h.action + " · v" + h.version
              }
            >
              <p>{h.note}</p>
              <pre>{JSON.stringify(JSON.parse(h.data), null, 2)}</pre>
              {editor && (
                <Action
                  path="content"
                  op="restore"
                  values={{ ...fields, snapshot: h.id }}
                  label="Pulihkan sebagai draf"
                />
              )}
            </Panel>
          ))}
      </Panel>
    </Panel>
  );
}
function Media() {
  const [progress, set] = useState(0),
    [err, fail] = useState("");
  function upload(e) {
    e.preventDefault();
    const xhr = new XMLHttpRequest(),
      body = new FormData(e.currentTarget);
    body.set("op", "asset");
    body.set("_token", document.querySelector("meta[name=csrf-token]").content);
    xhr.open("POST", "/tu/content");
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.onprogress = (e) => set(Math.round((100 * e.loaded) / e.total));
    xhr.onload = () => {
      if (xhr.status === 200) location.reload();
      else
        fail(
          "Gagal memproses media. Periksa ukuran, format, izin dan takarir.",
        );
    };
    xhr.onerror = () => fail("Koneksi terputus. Coba lagi.");
    xhr.send(body);
  }
  return (
    <>
      <Panel title="Unggah media">
        <form className="stack" onSubmit={upload}>
          <F
            name="file"
            label="JPG, PNG, WebP atau MP4"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.mp4"
          />
          <F name="description" label="Teks alternatif dan keterangan" />
          <F name="credit" label="Kredit dan sumber" />
          <F
            name="consent"
            label="Bukti izin publikasi dan pemeriksaan kelayakan"
          />
          <F
            name="caption"
            type="area"
            label="Takarir WEBVTT untuk video bersuara"
            optional
          />
          <F name="silent" type="checkbox" label="Video tanpa suara" optional />
          <progress max="100" value={progress} />
          <p>{err}</p>
          <button className="primary">Unggah</button>
        </form>
      </Panel>
      <Grid
        rows={d.assets
          .filter((x) => search(x.description))
          .map((m) => ({
            Media: (
              <a
                className="text"
                href={"/media/" + m.id}
                target="_blank"
                rel="noreferrer"
              >
                {m.description}
              </a>
            ),
            Jenis: m.kind,
            KB: Math.ceil(m.size / 1024),
            Sumber: m.credit,
            Izin: m.consent,
            Penggunaan: d.revisions
              .filter((r) => r.data.assets?.includes(m.id))
              .map((r) => r.data.title)
              .join(", "),
            Tindakan: !editor && (
              <Action
                path="content"
                op="removeAsset"
                label="Hapus"
                values={{ id: m.id }}
              />
            ),
          }))}
      />
    </>
  );
}
export default function Editorial() {
  const [tab, set] = useState(params.get("state") || "Semua"),
    [f, filter] = useState({});
  const row = d.revisions.find(
    (x) =>
      x.id === Number(params.get("edit")) &&
      x.author === d.uid &&
      ["Draf", "Perlu revisi"].includes(x.state),
  );
  if (editor && (row || params.has("new"))) return <Writer row={row} />;
  const list = d.revisions.filter(
    (r) =>
      ["Berita", "Pengumuman", "Agenda"].includes(r.kind) &&
      search(
        [r.data.title, r.data.byline, r.data.tags, r.data.category].join(" "),
      ) &&
      (tab === "Semua" ||
        (tab === r.state && (tab !== "Draf" || r.author === d.uid)) ||
        (tab === "Kalender" &&
          ["Terjadwal", "Gagal terbit", "Terbit"].includes(r.state)) ||
        (tab === "Arsip" &&
          ["Ditarik", "Arsip", "Sampah"].includes(r.state))) &&
      Object.entries(f).every(([k, v]) =>
        search(
          k === "date"
            ? new Date(r.edited).toISOString().slice(0, 10)
            : r[k] || r.data[k] || "",
          v,
        ),
      ),
  );
  return (
    <>
      <div className="tu-quick">
        {editor && (
          <>
            <a className="primary" href={link("konten", { new: 1 })}>
              Buat Berita / Konten
            </a>
            {d.headlines.length > 0 && (
              <Panel title="Dari pengumuman internal">
                <Action path="content" op="headline" label="Buat Draf Publik">
                  <F
                    name="id"
                    label="Salin judul saja"
                    items={options(d.headlines, "title")}
                  />
                </Action>
              </Panel>
            )}
          </>
        )}
      </div>
      <Card title="Ruang redaksi">
        <div className="tu-actions">
          {[
            "Semua",
            "Draf",
            "Ditinjau",
            "Kalender",
            "Terjadwal",
            "Gagal terbit",
            "Media",
            "Kategori & Tag",
            "Arsip",
            "Statistik",
          ].map((k) => (
            <button
              className={tab === k ? "primary" : "secondary"}
              onClick={() => set(k)}
              key={k}
            >
              {k === "Draf" ? "Draf Saya" : k}
            </button>
          ))}
        </div>
        {tab === "Media" ? (
          <Media />
        ) : tab === "Kategori & Tag" ? (
          <>
            {!editor && (
              <Action path="content" op="tax" label="Tambah">
                <F name="kind" label="Jenis" items={["Kategori", "Tag"]} />
                <F name="label" label="Nama" />
              </Action>
            )}
            {d.taxonomy.map((x) => (
              <div key={x.id} className="record">
                {x.kind} · {x.label}
                {!editor && (
                  <Action
                    path="content"
                    op="removeTax"
                    btn="text"
                    label="Hapus"
                    values={{ kind: x.kind, label: x.label }}
                  />
                )}
              </div>
            ))}
          </>
        ) : tab === "Statistik" ? (
          <>
            <form className="tu-filter">
              <input type="hidden" name="state" value="Statistik" />
              <F
                name="days"
                label="Periode"
                items={[
                  [7, "7 hari"],
                  [30, "30 hari"],
                ]}
                defaultValue={params.get("days") || 30}
              />
              <F
                name="from"
                type="date"
                label="Mulai khusus"
                optional
                defaultValue={params.get("from")}
              />
              <F
                name="until"
                type="date"
                label="Sampai"
                optional
                defaultValue={params.get("until")}
              />
              <button className="secondary">Terapkan</button>
            </form>
            <small>Diperbarui {new Date().toLocaleString("id-ID")}</small>
            <Grid
              rows={d.stats.map((x) => {
                const r = d.revisions.find(
                  (v) => v.article === x.article && v.state === "Terbit",
                );
                return {
                  Judul: r ? (
                    <a href={"/informasi/" + r.slug}>{r.data.title}</a>
                  ) : (
                    "Arsip"
                  ),
                  Kategori: r?.data.category,
                  Tanggal: r?.data.date,
                  Tayangan: x.views,
                  Unik: x.readers ?? "Data tidak tersedia",
                };
              })}
            />
          </>
        ) : (
          <>
            <div className="tu-filter">
              {[
                ["kind", "Jenis"],
                ["category", "Kategori"],
                ["tags", "Tag"],
                ["state", "Status"],
                ["date", "Tanggal perubahan"],
              ].map(([k, l]) => (
                <F
                  key={k}
                  optional
                  type={k === "date" ? "date" : "search"}
                  label={l}
                  onChange={(e) => filter({ ...f, [k]: e.target.value })}
                />
              ))}
            </div>
            {list.length ? (
              list
                .sort((a, b) =>
                  tab === "Kalender"
                    ? String(a.publish).localeCompare(String(b.publish))
                    : 0,
                )
                .map((r) => <Review key={r.id} r={r} />)
            ) : (
              <p>Tidak ada konten yang sesuai.</p>
            )}
          </>
        )}
      </Card>
    </>
  );
}

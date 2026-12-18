import React, { useState } from "react";

export const data = JSON.parse(document.getElementById("initial").textContent);
export function Icon({ name }) {
  return (
    <svg className="ic" aria-hidden="true">
      <use href={"/akademik.svg#" + name} />
    </svg>
  );
}
export function Brand({ staff = false }) {
  return (
    <a className="brand" href="/">
      <img src="/favicon.svg" alt="" />
      <span>
        {staff ? "Ruang Staf" : "Portal Murid"}
        <small>{data.school}</small>
      </span>
    </a>
  );
}
export function Card({ title, icon, extra, children }) {
  return (
    <section className="card">
      <div className="heading">
        <h2>
          {icon && <Icon name={icon} />}
          {title}
        </h2>
        {extra}
      </div>
      {children}
    </section>
  );
}
export function Field({
  label,
  name,
  type = "text",
  options,
  optional = false,
  ...props
}) {
  const attributes = { name, required: !optional, ...props };
  return (
    <label>
      {label}
      {options ? (
        <select {...attributes}>
          {options.map((o) => {
            const [v, t] = Array.isArray(o) ? o : [o, o];
            return (
              <option key={v} value={v}>
                {t}
              </option>
            );
          })}
        </select>
      ) : type === "area" ? (
        <textarea rows="3" {...attributes} />
      ) : (
        <input type={type} {...attributes} />
      )}
    </label>
  );
}
export function Password({
  label = "Password",
  name = "password",
  fresh = false,
}) {
  const [show, setShow] = useState(false);
  return (
    <label>
      {label}
      <span className="field">
        <Icon name="lock-keyhole" />
        <input
          type={show ? "text" : "password"}
          name={name}
          autoComplete={fresh ? "new-password" : "current-password"}
          required
          minLength={fresh ? 15 : 1}
          maxLength={128}
          placeholder={fresh ? "Minimal 15 karakter" : "Masukkan password"}
        />
        <button
          type="button"
          aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
          onClick={() => setShow(!show)}
        >
          <Icon name={show ? "eye-off" : "eye"} />
        </button>
      </span>
    </label>
  );
}
export function NewPassword() {
  return (
    <>
      <Password label="Password baru" fresh />
      <Password
        label="Konfirmasi password baru"
        name="password_confirmation"
        fresh
      />
    </>
  );
}
export function ChangePassword() {
  return (
    <Form action="/password" label="Simpan Perubahan">
      <Password name="current_password" label="Password saat ini" />
      <NewPassword />
      <small>
        Gunakan 15–128 karakter. Sesi pada perangkat lain akan berakhir.
      </small>
    </Form>
  );
}
export async function send(action, body) {
  const response = await fetch(action, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "X-CSRF-TOKEN": document.querySelector("meta[name=csrf-token]").content,
    },
    body,
  }).catch(() => {
    throw new Error("Koneksi terputus. Periksa jaringan lalu coba lagi.");
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Object.assign(
      new Error(
        {
          419: "Sesi berakhir. Muat ulang halaman.",
          429: "Terlalu banyak percobaan. Tunggu beberapa menit.",
          500: "Tidak bisa menyimpan data. Periksa isian lalu coba lagi.",
        }[response.status] ||
          Object.values(result.errors || {}).flat()[0] ||
          result.message ||
          "Gagal memproses permintaan.",
      ),
      { fields: result.errors },
    );
  return result;
}
export function Form({
  action,
  label,
  children,
  btn = "primary",
  icon,
  params = {},
  className = "stack",
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget,
      body = new FormData(form);
    for (const [key, value] of Object.entries(params)) body.set(key, value);
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await send(action, body);
      if (result.to) {
        location.assign(result.to);
        return;
      }
      if (result.reload) {
        location.reload();
        return;
      }
      setNotice(result.message);
      form.reset();
    } catch (e) {
      setError(e.message);
      const field = form.elements.namedItem(Object.keys(e.fields || {})[0]);
      if (field?.focus && field.type !== "hidden") {
        field.setCustomValidity(e.message);
        field.addEventListener("input", () => field.setCustomValidity(""), {
          once: true,
        });
        field.focus();
        field.reportValidity();
        field.setCustomValidity("");
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={className} onSubmit={submit}>
      {children}
      {error && (
        <div role="alert" className="warning">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="good">
          {notice}
        </div>
      )}
      <button type="submit" className={btn} disabled={busy}>
        {icon && <Icon name={icon} />}
        {busy ? "Memproses…" : label}
      </button>
    </form>
  );
}
export function Logout() {
  return <Form action="/keluar" label="Keluar" btn="plain" icon="log-out" />;
}
export function Table({ headers, rows }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {headers.map((s) => (
              <th key={s}>{s}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

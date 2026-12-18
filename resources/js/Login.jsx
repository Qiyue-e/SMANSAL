import React from "react";
import { data, Form, Brand, Icon, Password, NewPassword, Field } from "./ui";
export default function Login() {
  const mode = new URLSearchParams(location.search).get("mode"),
    staff = data.staff;
  const activate = staff
    ? mode === "undangan"
    : ["aktivasi", "lupa"].includes(mode);
  if (staff && mode === "verifikasi")
    return (
      <main className="entry">
        <section className="login">
          <div className="loginbox">
            <Brand staff />
            <h1>Verifikasi masuk</h1>
            <p>Periksa email staf. Kode berlaku lima menit.</p>
            <Form action="/verifikasi" label="Verifikasi">
              <Field
                name="pin"
                label="Kode enam digit"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
              />
            </Form>
            <a href="/admin" className="text">
              Masuk ulang
            </a>
          </div>
        </section>
      </main>
    );
  const title = staff
    ? activate
      ? "Aktivasi staf"
      : "Masuk Staf"
    : activate
      ? mode === "lupa"
        ? "Atur ulang password"
        : "Aktivasi akun"
      : "Selamat datang!";
  document.title = title + " · " + data.school;
  return (
    <main className="entry">
      <section className="login">
        <div className="loginbox">
          <Brand staff={staff} />
          <h1>{title}</h1>
          <p>
            {staff
              ? "Gunakan ID pegawai atau email resmi sekolah."
              : activate
                ? "Minta kode sekali pakai dari tata usaha. Kode berlaku 15 menit."
                : "Masuk untuk melanjutkan ke Portal Murid."}
          </p>
          <Form
            action="/sesi"
            label={activate ? "Simpan dan masuk" : "Masuk"}
            params={{
              mode: staff
                ? activate
                  ? "invite"
                  : "staff"
                : activate
                  ? "activate"
                  : "login",
            }}
          >
            <label>
              {staff
                ? "ID pegawai atau email"
                : "Nomor siswa atau email sekolah"}
              <span className="field">
                <Icon name="user-round" />
                <input
                  name="identifier"
                  type="text"
                  placeholder={
                    staff ? "ID pegawai atau email" : "Nomor atau email sekolah"
                  }
                  autoComplete="username"
                  required
                />
              </span>
            </label>
            {activate ? (
              <>
                <Field
                  label="Kode sekali pakai"
                  name="code"
                  defaultValue={location.hash.slice(1)}
                  autoComplete="one-time-code"
                />
                <NewPassword />
              </>
            ) : (
              <Password />
            )}
            {!staff && !activate && (
              <a className="forgot" href="?mode=lupa">
                Lupa Password?
              </a>
            )}
          </Form>
          {staff || activate ? (
            <a className="text" href="/murid/masuk">
              Kembali ke login murid
            </a>
          ) : (
            <>
              <p className="activate">
                Pertama kali masuk?{" "}
                <a className="text" href="?mode=aktivasi">
                  Aktivasi akun
                </a>
              </p>
              {data.demo && (
                <>
                  <div className="divider">atau</div>
                  <Form
                    action="/sesi"
                    params={{ mode: "demo" }}
                    label="Coba akun demo"
                    btn="secondary"
                    icon="graduation-cap"
                  />
                </>
              )}
            </>
          )}
        </div>
        <div className="help">
          <a href="/kontak">
            <Icon name="headphones" />
            Bantuan
          </a>
          ·
          <a href="/privasi">
            <Icon name="shield-check" />
            Privasi
          </a>
        </div>
      </section>
    </main>
  );
}

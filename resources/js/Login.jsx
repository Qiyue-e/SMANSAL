import React from "react";
import { data, Form, Brand, Icon, Password, NewPassword, Field } from "./ui";
export default function Login() {
  const mode = new URLSearchParams(location.search).get("mode"),
    staff = data.staff;
  const activate = !staff && ["aktivasi", "lupa"].includes(mode);
  const title = staff
    ? "Masuk Staf"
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
              ? "Gunakan akun admin atau guru."
              : activate
                ? "Minta kode sekali pakai dari tata usaha. Kode berlaku 15 menit."
                : "Masuk untuk melanjutkan ke Portal Murid."}
          </p>
          <Form
            action="/sesi"
            label={activate ? "Simpan dan masuk" : "Masuk"}
            params={{ mode: staff ? "staff" : activate ? "activate" : "login" }}
          >
            <label>
              {staff ? "Email staf" : "Nomor siswa atau email sekolah"}
              <span className="field">
                <Icon name="user-round" />
                <input
                  name="identifier"
                  type={staff ? "email" : "text"}
                  placeholder={
                    staff ? "Email staf" : "Nomor atau email sekolah"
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

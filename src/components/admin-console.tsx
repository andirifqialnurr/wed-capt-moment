"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { driveResultMessage, type AdminEvent, type AdminSession, type MfaEnrollment } from "@/lib/admin";
import styles from "@/app/admin/admin.module.css";

async function adminRequest<T>(path: string, body?: unknown): Promise<T> {
  const send = async () => {
    let response: Response;
    try { response = await fetch(`/api/admin/${path}`, { method: body === undefined ? "GET" : "POST", credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(30000), ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) }); }
    catch { throw new Error("Panel belum dapat diakses. Periksa koneksi, lalu coba kembali."); }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result || !("data" in result)) throw new Error(result?.message || "Permintaan belum berhasil. Muat ulang status atau coba kembali.");
    return result.data as T;
  };
  return navigator.locks ? navigator.locks.request("wcm-admin-session", send) : send();
}

export function AdminConsole() {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [enrollment, setEnrollment] = useState<MfaEnrollment | null>(null);
  const [disconnect, setDisconnect] = useState<AdminEvent | null>(null);
  const alert = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const redirectOutcome = useRef<string | null>(null);
  const focusAfterRefresh = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await adminRequest<AdminSession>("session");
      setSession(next);
      if (next.stage !== "mfa") setEnrollment(null);
    } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get("drive");
    if (outcome) { redirectOutcome.current = outcome; window.history.replaceState(null, "", "/admin"); }
    const initialize = async () => {
      try {
        const next = await adminRequest<AdminSession>("session");
        if (!active) return;
        setSession(next);
        if (redirectOutcome.current && redirectOutcome.current !== "connected") setNotice(driveResultMessage(redirectOutcome.current));
      } catch (reason) { if (active) setError(reason instanceof Error ? reason.message : "Panel belum tersedia."); }
      finally { if (active) setLoading(false); }
    };
    void initialize();
    return () => { active = false; };
  }, []);
  useEffect(() => { if (error) alert.current?.focus(); }, [error]);
  useEffect(() => { if (disconnect) dialog.current?.showModal(); }, [disconnect]);
  useEffect(() => {
    if (!focusAfterRefresh.current) return;
    const element = document.getElementById(focusAfterRefresh.current);
    if (element && !(element instanceof HTMLButtonElement && element.disabled)) { element.focus(); focusAfterRefresh.current = null; }
  }, [session, busy]);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError("");
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Permintaan belum berhasil."); }
    finally { setBusy(false); }
  }
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await run(async () => {
      try { await adminRequest("login", { email: String(data.get("email") || "").trim(), password: String(data.get("password") || "") }); }
      finally { const password = form.elements.namedItem("password"); if (password instanceof HTMLInputElement) password.value = ""; }
      setNotice(""); await load();
    });
  }
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await run(async () => {
      try { await adminRequest("mfa/verify", { factorId: enrollment?.factorId || String(data.get("factorId") || ""), code: String(data.get("code") || "") }); }
      finally { const code = form.elements.namedItem("code"); if (code instanceof HTMLInputElement) code.value = ""; }
      setEnrollment(null); setNotice(""); await load();
    });
  }
  async function connect(eventId: string) {
    await run(async () => {
      const result = await adminRequest<{ authorizationUrl: string }>("drive/connect", { eventId });
      const url = new URL(result.authorizationUrl);
      if (url.origin !== "https://accounts.google.com" || url.pathname !== "/o/oauth2/v2/auth") throw new Error("Alamat otorisasi tidak sesuai. Jangan lanjutkan; muat ulang panel.");
      window.location.assign(url.toString());
    });
  }
  const closeDialog = () => { dialog.current?.close(); setDisconnect(null); returnFocus.current?.focus(); };
  const logout = () => run(async () => { await adminRequest("logout", {}); setSession({ stage: "login" }); setEnrollment(null); setNotice(""); });
  const verifiedFactors = session?.stage === "mfa" ? session.factors.filter(factor => factor.verified) : [];

  return <div className={styles.workspace}>
    {error && !disconnect && <div className={styles.error} role="alert" tabIndex={-1} ref={alert}><p>{error}</p>{!session && <button className="text-button" type="button" disabled={busy || loading} onClick={() => run(load)}>Periksa ulang layanan admin</button>}</div>}
    {notice && <div className={styles.notice} role="status"><p>{notice}</p></div>}
    {loading && <p role="status">Memuat sesi dan status pengelola…</p>}
    {!session && !loading && <section className={styles.section}><h2>Login belum tersedia</h2><p>Database dan layanan autentikasi pengelola perlu dikonfigurasi di server. Halaman ini tidak membuat akun atau koneksi palsu.</p><p>Demo undangan tetap dapat digunakan dengan penyimpanan foto di browser.</p><Link className="text-link" href="/">Kembali ke demo undangan</Link></section>}
    {session && <>
      {session.stage !== "login" && <div className={styles.sessionBar}><p>Sesi khusus pengelola</p><button className="text-button" type="button" disabled={busy} onClick={logout}>Keluar dari panel</button></div>}
      {session.stage === "login" && <section className={styles.section}>
        <h2>Masuk sebagai pengelola</h2>
        <div className={styles.authLayout}>
          <form className={styles.form} onSubmit={login} aria-busy={busy}>
            <div className={styles.field}><label htmlFor="admin-email">Email akun pengelola</label><input id="admin-email" name="email" type="email" autoComplete="username" required maxLength={320} disabled={busy} /></div>
            <div className={styles.field}><label htmlFor="admin-password">Kata sandi</label><input id="admin-password" name="password" type="password" autoComplete="current-password" required maxLength={1024} disabled={busy} /></div>
            <button className="button" type="submit" disabled={busy}>{busy ? "Memeriksa akun…" : "Masuk ke panel"}</button>
          </form>
          <aside className={styles.guidance}><h3>Akun pengelola, bukan akun tamu</h3><p>Gunakan akun yang sudah ditunjuk oleh operator. Setelah masuk, verifikasi dengan aplikasi autentikator sebelum mengelola Drive.</p><p>Koneksi Google dilakukan terpisah. Gunakan kata sandi akun aplikasi yang ditetapkan melalui Supabase. Login Google dilakukan di halaman Google saat menghubungkan Drive.</p><p>Transfer foto server belum diaktifkan pada tahap ini. Foto demo tetap berada di browser.</p></aside>
        </div>
      </section>}
      {session.stage === "denied" && <section className={styles.section}><h2>Akun belum mendapat acara</h2><p>Operator perlu menugaskan akun ini sebagai pengelola melalui konfigurasi server. Mengetahui alamat halaman admin tidak memberikan akses acara.</p><button className="button button-outline" type="button" disabled={busy} onClick={() => run(load)}>Periksa kembali penugasan</button></section>}
      {session.stage === "mfa" && <section className={styles.section}>
        <h2>{verifiedFactors.length ? "Verifikasi autentikator" : "Siapkan autentikator"}</h2>
        <div className={styles.authLayout}>
          <div>
            {!verifiedFactors.length && !enrollment && <><p>Tambahkan akun ini ke aplikasi autentikator, lalu verifikasi kode sebelum membuka pengaturan Drive.</p><div className={styles.actions}><button className="button" type="button" disabled={busy} onClick={() => run(async () => { setEnrollment(await adminRequest<MfaEnrollment>("mfa/enroll", {})); })}>{busy ? "Menyiapkan autentikator…" : "Tampilkan QR autentikator"}</button></div></>}
            {enrollment && <><p>Pindai QR ini dengan aplikasi autentikator Anda.</p><Image unoptimized className={styles.qr} src={enrollment.qr} width={320} height={320} alt="QR penyiapan aplikasi autentikator. Pilihan kunci manual tersedia di bawah." /><details className={styles.manual}><summary>Gunakan kunci manual</summary><p>Masukkan kunci ini hanya di aplikasi autentikator milik Anda. Jangan membagikannya.</p><code>{enrollment.manualKey}</code></details></>}
            {(verifiedFactors.length > 0 || enrollment) && <form className={styles.form} onSubmit={verify} aria-busy={busy}>
              {!enrollment && <div className={styles.field}><label htmlFor="admin-factor">Autentikator terdaftar</label><select id="admin-factor" name="factorId" disabled={busy}>{verifiedFactors.map((factor, index) => <option key={factor.id} value={factor.id}>Autentikator {index + 1}</option>)}</select></div>}
              <div className={styles.field}><label htmlFor="admin-code">Kode autentikator</label><input id="admin-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required disabled={busy} aria-describedby="admin-code-hint" /><p id="admin-code-hint" className={styles.hint}>Masukkan enam angka terbaru dari aplikasi autentikator.</p></div>
              <button className="button" type="submit" disabled={busy}>{busy ? "Memverifikasi kode…" : "Verifikasi dan buka panel"}</button>
            </form>}
          </div>
          <aside className={styles.guidance}><h3>Hanya untuk akun Anda</h3><p>QR dan kunci manual hanya ditampilkan saat penyiapan. Jangan mengirim QR, kunci, atau kode autentikator melalui chat.</p><p>Koneksi Drive membutuhkan verifikasi ini dan penugasan acara yang valid. Tamu tidak melewati langkah ini.</p></aside>
        </div>
      </section>}
      {session.stage === "ready" && <section className={styles.section}>
        <h2>Drive penyelenggara</h2>
        <p>Izin Google disimpan melalui secret manager, bukan di kode atau database aplikasi. Tahap ini belum membuat folder, mengubah sharing, atau mengirim foto tamu.</p>
        {!session.driveAvailable && <p className={styles.notice}>Konfigurasi koneksi Drive permanen belum lengkap. Operator perlu menyiapkan OAuth dan Google Secret Manager sebelum koneksi dapat dimulai.</p>}
        {!session.events.length && <p>Belum ada acara yang dapat dibuka. Periksa kembali penugasan akun dengan operator.</p>}
        {session.events.map(event => <article className={styles.event} key={event.id}>
          <div><h3>{event.title}</h3><p className={styles.status}>{event.driveConnected ? "Izin Drive tersimpan" : "Drive belum dihubungkan"}</p><p>{event.driveConnected ? "Credential tersimpan pada koneksi ini. Akses Google tetap dapat dicabut atau kedaluwarsa." : "Hubungkan akun Google pemilik album setelah konfigurasi server siap."}</p><p>Upload server belum aktif. Label dan penyimpanan foto demo tidak berubah.</p></div>
          <div>
            {event.role === "owner" ? <><div className={styles.actions}><button id={`admin-drive-${event.id}`} className="button" type="button" disabled={busy || !session.driveAvailable} onClick={() => connect(event.id)}>{busy ? "Memproses…" : event.driveConnected ? "Hubungkan ulang Drive" : "Hubungkan Google Drive"}</button>{event.driveConnected && <button className="text-button" type="button" disabled={busy} onClick={click => { setError(""); returnFocus.current = click.currentTarget; setDisconnect(event); }}>Putuskan koneksi aplikasi</button>}</div><p className={styles.hint}>Google akan meminta Anda memilih akun dan memberikan persetujuan. Gunakan akun pemilik Drive.</p></> : <p>Hanya pemilik acara yang dapat mengganti koneksi Drive.</p>}
          </div>
        </article>)}
        <div className={styles.actions}><button className="button button-outline" type="button" disabled={busy || loading} onClick={() => run(load)}>Muat ulang status koneksi</button></div>
      </section>}
    </>}
    <dialog className={styles.dialog} ref={dialog} aria-labelledby="disconnect-title" onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => { setDisconnect(null); returnFocus.current?.focus(); }}>
      <h2 id="disconnect-title">Putuskan koneksi aplikasi?</h2><p>Acara {disconnect?.title} tidak akan memakai credential ini lagi. File, folder, dan sharing Drive tidak diubah.</p><p>Penghapusan credential tersimpan memerlukan cleanup server. Persetujuan aplikasi pada akun Google tidak dicabut otomatis.</p>
      {error && disconnect && <div className={styles.error} role="alert" tabIndex={-1} ref={alert}><p>{error}</p></div>}
      <div className={styles.actions}><button className="button" type="button" disabled={busy} onClick={() => run(async () => { if (!disconnect) return; await adminRequest("drive/disconnect", { eventId: disconnect.id }); focusAfterRefresh.current = `admin-drive-${disconnect.id}`; closeDialog(); setNotice("Drive diputus dari aplikasi. Credential menunggu cleanup server; file dan persetujuan di Google tidak dihapus."); await load(); })}>{busy ? "Memutus koneksi…" : "Putuskan dari aplikasi"}</button><button className="button button-outline" type="button" disabled={busy} onClick={closeDialog}>Batal</button></div>
    </dialog>
  </div>;
}

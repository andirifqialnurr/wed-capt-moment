import { createServer, type ServerResponse } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { CALLBACK_PATH, DriveCheckError, driveCheckConfig, safeDriveError, type DriveCheckConfig, type DriveCheckOutcome, type DriveCheckProvider } from "./google-drive-check";

const BINDING_COOKIE = "wcm-drive-check-binding";
const success: DriveCheckOutcome = { ok: true, code: "DRIVE_CHECK_OK", message: "Persetujuan Google dan akses Drive API berhasil diuji." };
const cancelled: DriveCheckOutcome = { ok: false, code: "CANCELLED", message: "Pengujian dihentikan. Tidak ada token yang disimpan." };
const nonce = () => randomBytes(32).toString("base64url");
function matches(actual: string | undefined | null, expected: string) {
  return !!actual && /^[A-Za-z0-9_-]{43}$/.test(actual) && timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
}
function binding(header: string | undefined) {
  const values = (header || "").split(";").map(item => item.trim()).filter(item => item.startsWith(`${BINDING_COOKIE}=`));
  return values.length === 1 ? values[0].slice(BINDING_COOKIE.length + 1) : undefined;
}
function respond(response: ServerResponse, status: number, text: string, extra: Record<string, string> = {}) {
  response.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store", Pragma: "no-cache",
    "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    ...extra,
  });
  response.end(text);
}

export async function startLocalDriveCheck(config: DriveCheckConfig, provider: DriveCheckProvider, options: { lifetimeMs?: number } = {}) {
  driveCheckConfig({ GOOGLE_CLIENT_ID: config.clientId, GOOGLE_CLIENT_SECRET: config.clientSecret, GOOGLE_REDIRECT_URI: config.redirectUri });
  const lifetimeMs = options.lifetimeMs ?? 600000;
  if (!Number.isFinite(lifetimeMs) || lifetimeMs < 50 || lifetimeMs > 600000) throw new DriveCheckError("CHECK_LIFETIME", "Masa tunggu alat harus paling lama sepuluh menit.");
  const startPath = `/drive-check/${nonce()}`;
  const resultPath = `/drive-check/result/${nonce()}`;
  let phase: "ready" | "preparing" | "waiting" | "checking" | "finished" | "stopped" = "ready";
  let attempt: { state: string; binding: string; verifier: string } | undefined;
  let outcome: DriveCheckOutcome | undefined;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  let receiptTimeout: ReturnType<typeof setTimeout> | undefined;
  let closing: Promise<DriveCheckOutcome> | undefined;
  let resolveFinished!: (result: DriveCheckOutcome) => void;
  const finished = new Promise<DriveCheckOutcome>(resolve => { resolveFinished = resolve; });

  const server = createServer({ maxHeaderSize: 8192, requestTimeout: 5000, headersTimeout: 5000, keepAliveTimeout: 1000 }, (request, response) => {
    void handle().catch(() => {
      if (!response.headersSent && !response.destroyed) respond(response, 500, "Pengujian lokal belum berhasil. Ulangi melalui terminal.\n");
      void close({ ok: false, code: "LOCAL_CHECK_FAILED", message: "Pengujian lokal belum berhasil. Jalankan ulang alat." });
    });
    async function handle() {
      if (request.headers.host?.toLowerCase() !== config.host || !["127.0.0.1", "::ffff:127.0.0.1"].includes(request.socket.remoteAddress || "")) {
        respond(response, 421, "Alamat permintaan tidak sesuai dengan alat lokal.\n"); return;
      }
      if (request.method !== "GET") { respond(response, 405, "Gunakan GET untuk alur OAuth lokal.\n", { Allow: "GET" }); return; }
      if (!request.url || request.url.length > 8192) { respond(response, 414, "Alamat permintaan terlalu panjang.\n"); return; }
      let url: URL;
      try { url = new URL(request.url, config.origin); }
      catch { respond(response, 400, "Alamat tidak valid.\n"); return; }
      if (url.origin !== config.origin) { respond(response, 421, "Origin tidak sesuai.\n"); return; }
      if (url.pathname === "/favicon.ico") { respond(response, 204, ""); return; }
      if (url.pathname === "/") { respond(response, 200, "Alat uji OAuth Google Drive lokal.\nBuka tautan sekali pakai yang tercetak di terminal.\nIni bukan halaman undangan atau koneksi Drive produksi.\n"); return; }
      if (url.pathname === startPath && !url.search) {
        if (phase !== "ready") { respond(response, 409, "Tautan sudah dipakai. Lanjutkan persetujuan Google\natau jalankan ulang alat jika ingin mencoba kembali.\n"); return; }
        phase = "preparing";
        const state = nonce();
        const browserBinding = nonce();
        try {
          const prepared = await provider.authorize(state);
          const authorization = new URL(prepared.url);
          if (authorization.protocol !== "https:" || authorization.hostname !== "accounts.google.com" || authorization.username || authorization.password) throw new DriveCheckError("OAUTH_URL_INVALID", "Alamat otorisasi Google tidak sesuai.");
          if ((phase as string) === "stopped") return;
          attempt = { state, binding: browserBinding, verifier: prepared.verifier };
          phase = "waiting";
          respond(response, 302, "Lanjutkan persetujuan di Google.\n", {
            Location: authorization.toString(),
            "Set-Cookie": `${BINDING_COOKIE}=${browserBinding}; Path=${CALLBACK_PATH}; HttpOnly; SameSite=Lax; Max-Age=${Math.ceil(lifetimeMs / 1000)}`,
          });
        } catch (reason) {
          if ((phase as string) === "stopped") return;
          setOutcome(safeDriveError(reason));
          respond(response, 303, "Lihat hasil pengujian lokal.\n", { Location: `${config.origin}${resultPath}` });
        }
        return;
      }
      if (url.pathname === resultPath && !url.search && outcome) {
        const text = `${outcome.message}\nKode: ${outcome.code}\n\nTidak ada file/folder yang dibuat atau diubah.\nTidak ada sharing yang diubah.\nToken tidak disimpan ke file, database, atau halaman ini.\nKoneksi produksi aplikasi belum diaktifkan.\n\nAnda dapat menutup halaman ini dan kembali ke terminal.\n`;
        response.once("finish", () => { setTimeout(() => { void close(outcome); }, 25).unref(); });
        respond(response, 200, text);
        return;
      }
      if (url.pathname !== CALLBACK_PATH) { respond(response, 404, "Halaman alat tidak tersedia.\n"); return; }
      if (phase !== "waiting" || !attempt) { respond(response, 409, "Tidak ada otorisasi aktif untuk callback ini.\nJalankan alat dan buka tautan dari terminal.\n"); return; }
      const params = url.searchParams;
      if (params.getAll("state").length !== 1 || !matches(params.get("state"), attempt.state) || !matches(binding(request.headers.cookie), attempt.binding)) {
        respond(response, 400, "State atau cookie browser tidak sesuai.\nGunakan browser yang memulai persetujuan Google.\n"); return;
      }
      const error = params.get("error");
      const code = params.get("code");
      if (params.getAll("error").length > 1 || params.getAll("code").length > 1 || params.has("error") === params.has("code") || (params.has("error") && !error) || (params.has("code") && (!code || code.length > 4096))) {
        respond(response, 400, "Callback Google tidak lengkap atau ambigu.\n"); return;
      }
      const verifier = attempt.verifier;
      attempt = undefined;
      phase = "checking";
      if (error) {
        setOutcome(new DriveCheckError(error === "access_denied" ? "CONSENT_DECLINED" : "OAUTH_DECLINED", "Persetujuan belum diberikan. Tidak ada akses Drive yang diuji."));
      } else {
        try {
          await provider.check(code!, verifier);
          if ((phase as string) === "stopped") return;
          setOutcome(success);
        } catch (reason) {
          if ((phase as string) === "stopped") return;
          setOutcome(safeDriveError(reason));
        }
      }
      respond(response, 303, "Lihat hasil pengujian lokal.\n", {
        Location: `${config.origin}${resultPath}`,
        "Set-Cookie": `${BINDING_COOKIE}=; Path=${CALLBACK_PATH}; HttpOnly; SameSite=Lax; Max-Age=0`,
      });
    }
  });

  function setOutcome(value: DriveCheckOutcome | DriveCheckError) {
    outcome = value instanceof DriveCheckError ? { ok: false, code: value.code, message: value.message } : value;
    attempt = undefined;
    phase = "finished";
    clearTimeout(expiry); expiry = undefined;
    provider.dispose();
    receiptTimeout = setTimeout(() => { void close(outcome); }, 30000);
    receiptTimeout.unref();
  }
  function close(result = outcome || cancelled) {
    return closing ??= new Promise<DriveCheckOutcome>(resolve => {
      phase = "stopped";
      attempt = undefined;
      clearTimeout(expiry); expiry = undefined;
      clearTimeout(receiptTimeout); receiptTimeout = undefined;
      provider.dispose();
      let done = false;
      const complete = () => {
        if (done) return;
        done = true; clearTimeout(force);
        resolveFinished(result); resolve(result);
      };
      const force = setTimeout(() => { server.closeAllConnections(); complete(); }, 1000);
      force.unref();
      server.close(complete);
      server.closeIdleConnections();
    });
  }
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(config.port, "127.0.0.1", () => { server.removeListener("error", reject); resolve(); });
    });
  } catch {
    provider.dispose();
    throw new DriveCheckError("CALLBACK_PORT_UNAVAILABLE", `Port callback ${config.port} tidak dapat dipakai. Periksa apakah server lain berjalan; alat tidak menghentikan proses tersebut.`);
  }
  server.on("error", () => { void close({ ok: false, code: "LOCAL_SERVER_FAILED", message: "Server pengujian lokal berhenti. Jalankan ulang alat." }); });
  expiry = setTimeout(() => { void close({ ok: false, code: "CHECK_EXPIRED", message: "Waktu pengujian habis. Jalankan ulang alat jika ingin melanjutkan." }); }, lifetimeMs);
  expiry.unref();
  return { startUrl: `${config.origin}${startPath}`, finished, close };
}

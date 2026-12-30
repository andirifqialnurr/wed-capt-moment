import "server-only";
import { backendConfig } from "../config";
import { BackendError } from "../errors";

export const adminUnavailable = () => new BackendError(503, "ADMIN_UNAVAILABLE", "Panel pengelola belum tersedia. Periksa konfigurasi layanan admin.", 30);
export const driveUnavailable = () => new BackendError(503, "DRIVE_UNAVAILABLE", "Koneksi Drive permanen belum tersedia. Periksa konfigurasi OAuth dan secret manager.", 30);
export const adminRequired = () => new BackendError(401, "ADMIN_SESSION_REQUIRED", "Silakan masuk kembali sebagai pengelola.");
export const mfaRequired = () => new BackendError(403, "MFA_REQUIRED", "Verifikasi aplikasi autentikator diperlukan.");

export function adminConfig(env: Record<string, string | undefined> = process.env) {
  let backend: ReturnType<typeof backendConfig>;
  try { backend = backendConfig(env); } catch { throw adminUnavailable(); }
  let url: URL;
  try { url = new URL(env.SUPABASE_URL || ""); } catch { throw adminUnavailable(); }
  const local = backend.local && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw adminUnavailable();
  const key = env.SUPABASE_PUBLISHABLE_KEY || "";
  if (!/^sb_publishable_[A-Za-z0-9_-]{20,200}$/.test(key)) throw adminUnavailable();
  const secure = !backend.local || backend.origin.startsWith("https:");
  return { ...backend, supabaseUrl: url.origin, publishableKey: key, cookieName: `${secure ? "__Host-" : ""}wcm-admin-auth`, secure };
}
export type AdminConfig = ReturnType<typeof adminConfig>;

export function driveConfig(config: Pick<AdminConfig, "origin">, env: Record<string, string | undefined> = process.env) {
  const clientId = env.GOOGLE_CLIENT_ID || "";
  const clientSecret = env.GOOGLE_CLIENT_SECRET || "";
  const redirectUri = `${config.origin}/api/admin/drive/callback`;
  const project = env.GOOGLE_SECRET_MANAGER_PROJECT_ID || "";
  if (!/^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId) || clientSecret.length < 16 || clientSecret.length > 256 || clientSecret !== clientSecret.trim() || /[\x00-\x1f\x7f]/.test(clientSecret) || /^(isi_|nilai_|your_|placeholder)/i.test(clientSecret) || env.GOOGLE_REDIRECT_URI !== redirectUri || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)) throw driveUnavailable();
  return { clientId, clientSecret, redirectUri, project };
}
export type DriveConfig = ReturnType<typeof driveConfig>;
export const pkceCookieName = (id: string, secure: boolean) => `${secure ? "__Host-" : ""}wcm-drive-${id}`;

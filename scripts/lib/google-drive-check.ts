import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";

export const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const DRIVE_ABOUT_URL = "https://www.googleapis.com/drive/v3/about";
export const CALLBACK_PATH = "/api/admin/drive/callback";

export class DriveCheckError extends Error {
  constructor(public readonly code: string, message: string) { super(message); }
}

export function driveCheckConfig(env: Record<string, string | undefined> = process.env) {
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  const redirectUri = env.GOOGLE_REDIRECT_URI;
  if (!clientId || !/^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId)) throw new DriveCheckError("CONFIG_CLIENT_ID", "GOOGLE_CLIENT_ID belum diisi dengan OAuth Client ID web yang valid.");
  if (!clientSecret || clientSecret !== clientSecret.trim() || clientSecret.length < 16 || clientSecret.length > 256 || /[\x00-\x1f\x7f]/.test(clientSecret) || /^(isi_|nilai_|your_|placeholder)/i.test(clientSecret)) throw new DriveCheckError("CONFIG_CLIENT_SECRET", "GOOGLE_CLIENT_SECRET belum diisi dengan nilai yang valid.");
  let callback: URL;
  try { callback = new URL(redirectUri || ""); }
  catch { throw new DriveCheckError("CONFIG_CALLBACK", "GOOGLE_REDIRECT_URI belum berupa URL callback yang valid."); }
  const port = Number(callback.port);
  if (callback.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(callback.hostname) || !Number.isInteger(port) || port < 1024 || port > 65535 || callback.pathname !== CALLBACK_PATH || callback.username || callback.password || callback.search || callback.hash || redirectUri !== callback.toString()) {
    throw new DriveCheckError("CONFIG_CALLBACK", "Alat lokal memerlukan callback HTTP localhost/127.0.0.1, port 1024–65535, dan path /api/admin/drive/callback tanpa query.");
  }
  return { clientId, clientSecret, redirectUri: callback.toString(), origin: callback.origin, host: callback.host, port };
}
export type DriveCheckConfig = ReturnType<typeof driveCheckConfig>;
export type DriveCheckOutcome = { ok: boolean; code: string; message: string };
export interface DriveCheckProvider {
  authorize(state: string): Promise<{ url: string; verifier: string }>;
  check(code: string, verifier: string): Promise<void>;
  dispose(): void;
}

export function safeDriveError(reason: unknown, stage: "oauth" | "drive" = "oauth"): DriveCheckError {
  if (reason instanceof DriveCheckError) return reason;
  const response = (reason as { response?: { status?: number; data?: { error?: string | { status?: string; errors?: { reason?: string }[] } } } })?.response;
  const error = response?.data?.error;
  if (error === "invalid_client") return new DriveCheckError("OAUTH_CLIENT_REJECTED", "Google menolak Client ID/Secret. Periksa pasangan kredensial OAuth web pada project yang sama.");
  if (error === "invalid_grant") return new DriveCheckError("OAUTH_CODE_REJECTED", "Kode OAuth tidak dapat dipakai. Jalankan ulang alat dan ulangi persetujuan Google.");
  const details = typeof error === "object" && error ? error.errors?.map(item => item.reason) || [] : [];
  if (details.some(value => ["accessNotConfigured", "serviceDisabled"].includes(value || ""))) return new DriveCheckError("DRIVE_API_DISABLED", "Google Drive API belum aktif pada project OAuth ini, atau aktivasi belum selesai.");
  if (stage === "drive") return new DriveCheckError("DRIVE_CHECK_FAILED", "Drive API belum dapat diakses. Periksa izin drive.file, aktivasi API, dan koneksi internet, lalu ulangi.");
  return new DriveCheckError("OAUTH_CHECK_FAILED", "Otorisasi Google belum selesai. Periksa koneksi internet, test user, dan konfigurasi OAuth, lalu ulangi.");
}

export class GoogleDriveCheck implements DriveCheckProvider {
  private readonly client: OAuth2Client;
  private readonly abort = new AbortController();
  constructor(private readonly config: DriveCheckConfig, client?: OAuth2Client) {
    this.client = client ?? new OAuth2Client({ clientId: config.clientId, clientSecret: config.clientSecret, redirectUri: config.redirectUri, eagerRefreshThresholdMillis: 0 });
    // Authorization codes are single-use; do not retry an ambiguous token exchange.
    this.client.transporter.interceptors.request.add({ resolved: async options => {
      options.retry = false;
      options.timeout = 15000;
      options.signal = this.abort.signal;
      return options;
    } });
  }
  async authorize(state: string) {
    const pkce = await this.client.generateCodeVerifierAsync();
    if (!pkce.codeChallenge) throw new DriveCheckError("PKCE_UNAVAILABLE", "Library Google belum dapat menyiapkan PKCE.");
    const url = this.client.generateAuthUrl({
      access_type: "online", prompt: "consent", include_granted_scopes: false,
      scope: [DRIVE_FILE_SCOPE], state, code_challenge: pkce.codeChallenge, code_challenge_method: CodeChallengeMethod.S256,
    });
    return { url, verifier: pkce.codeVerifier };
  }
  async check(code: string, verifier: string) {
    let stage: "oauth" | "drive" = "oauth";
    try {
      const { tokens } = await this.client.getToken({ code, codeVerifier: verifier, redirect_uri: this.config.redirectUri });
      try {
        if (!tokens.access_token) throw new DriveCheckError("OAUTH_TOKEN_MISSING", "Google belum memberikan token akses.");
        const info = await this.client.getTokenInfo(tokens.access_token);
        if (info.aud !== this.config.clientId || info.expiry_date <= Date.now()) throw new DriveCheckError("OAUTH_TOKEN_INVALID", "Token tidak sesuai dengan aplikasi atau sudah kedaluwarsa.");
        if (!info.scopes.includes(DRIVE_FILE_SCOPE)) throw new DriveCheckError("DRIVE_SCOPE_MISSING", "Izin drive.file belum diberikan. Ulangi persetujuan dengan izin yang diminta.");
        this.client.setCredentials({ access_token: tokens.access_token, expiry_date: tokens.expiry_date, token_type: tokens.token_type });
        stage = "drive";
        const response = await this.client.request<{ storageQuota?: { usage?: string; limit?: string } }>({
          method: "GET", url: DRIVE_ABOUT_URL, params: { fields: "storageQuota(limit,usage)" }, retry: false,
        });
        if (response.status !== 200 || !response.data?.storageQuota || typeof response.data.storageQuota !== "object") throw new DriveCheckError("DRIVE_RESPONSE_INVALID", "Drive belum memberikan informasi kuota yang diharapkan.");
      } finally {
        this.client.setCredentials({});
        tokens.access_token = undefined;
        tokens.refresh_token = undefined;
        tokens.id_token = undefined;
      }
    } catch (reason) { throw safeDriveError(reason, stage); }
  }
  dispose() {
    this.abort.abort();
    this.client.setCredentials({});
  }
}

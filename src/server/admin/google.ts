import "server-only";
import { OAuth2Client, CodeChallengeMethod } from "google-auth-library";
import { BackendError } from "../errors";
import type { DriveConfig } from "./config";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export interface DriveOAuth {
  authorize(state: string): Promise<{ url: string; verifier: string }>;
  exchange(code: string, verifier: string): Promise<{ refreshToken: string }>;
  dispose(): void;
}
export class GoogleDriveOAuth implements DriveOAuth {
  private readonly client: OAuth2Client;
  private readonly controller = new AbortController();
  constructor(private readonly config: DriveConfig, client?: OAuth2Client) {
    this.client = client ?? new OAuth2Client({ clientId: config.clientId, clientSecret: config.clientSecret, redirectUri: config.redirectUri, eagerRefreshThresholdMillis: 0 });
    // A lost response must not retry a single-use authorization code.
    this.client.transporter.interceptors.request.add({ resolved: async options => { options.retry = false; options.timeout = 15000; options.signal = this.controller.signal; return options; } });
  }
  async authorize(state: string) {
    const pkce = await this.client.generateCodeVerifierAsync();
    if (!pkce.codeChallenge) throw new BackendError(503, "DRIVE_PKCE_UNAVAILABLE", "Otorisasi Google belum dapat disiapkan.");
    return {
      url: this.client.generateAuthUrl({ access_type: "offline", prompt: "consent select_account", include_granted_scopes: false, scope: [DRIVE_SCOPE], state, code_challenge: pkce.codeChallenge, code_challenge_method: CodeChallengeMethod.S256 }),
      verifier: pkce.codeVerifier,
    };
  }
  async exchange(code: string, verifier: string) {
    try {
      const { tokens } = await this.client.getToken({ code, codeVerifier: verifier, redirect_uri: this.config.redirectUri });
      try {
        if (!tokens.access_token || !tokens.refresh_token) throw new BackendError(409, "DRIVE_REFRESH_MISSING", "Google belum memberikan izin offline. Ulangi koneksi dan persetujuan.");
        const info = await this.client.getTokenInfo(tokens.access_token);
        if (info.aud !== this.config.clientId || !Number.isFinite(info.expiry_date) || info.expiry_date <= Date.now() || !info.scopes.includes(DRIVE_SCOPE)) throw new BackendError(403, "DRIVE_SCOPE_REJECTED", "Audience atau izin Drive tidak sesuai dengan aplikasi.");
        this.client.setCredentials({ access_token: tokens.access_token, token_type: tokens.token_type, expiry_date: tokens.expiry_date });
        const response = await this.client.request<{ storageQuota?: object }>({ method: "GET", url: "https://www.googleapis.com/drive/v3/about", params: { fields: "storageQuota(limit,usage)" }, retry: false });
        if (!response.data?.storageQuota || Array.isArray(response.data.storageQuota) || typeof response.data.storageQuota !== "object") throw new BackendError(502, "DRIVE_RESPONSE_INVALID", "Drive belum memberikan metadata yang diperlukan.");
        return { refreshToken: tokens.refresh_token };
      } finally { tokens.access_token = undefined; tokens.refresh_token = undefined; tokens.id_token = undefined; this.client.setCredentials({}); }
    } catch (reason) {
      if (reason instanceof BackendError) throw reason;
      throw new BackendError(502, "DRIVE_OAUTH_FAILED", "Otorisasi atau pemeriksaan Drive gagal. Periksa konfigurasi Google dan ulangi koneksi.");
    }
  }
  dispose() { this.controller.abort(); this.client.setCredentials({}); }
}

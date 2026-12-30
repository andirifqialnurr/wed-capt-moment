import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { BackendError } from "../errors";
import type { AdminActor } from "./auth";
import type { DriveConfig } from "./config";
import { driveUnavailable } from "./config";
import { GoogleDriveOAuth, type DriveOAuth } from "./google";
import { GoogleDriveSecrets, type DriveSecrets } from "./secrets";
import { AdminStore, assertMfa } from "./store";

type Factories = { oauth: () => DriveOAuth; secrets: () => DriveSecrets };
export class DriveConnections {
  private readonly factories: Factories;
  constructor(readonly store: AdminStore, readonly config: DriveConfig, factories?: Factories) {
    this.factories = factories ?? { oauth: () => new GoogleDriveOAuth(config), secrets: () => new GoogleDriveSecrets(config.project) };
  }
  async start(actor: AdminActor, eventId: string) {
    assertMfa(actor);
    const state = `${randomUUID()}.${randomBytes(32).toString("base64url")}`;
    const oauth = this.factories.oauth();
    try {
      const prepared = await oauth.authorize(state);
      const url = new URL(prepared.url);
      if (url.origin !== "https://accounts.google.com" || url.pathname !== "/o/oauth2/v2/auth" || url.searchParams.get("state") !== state) throw driveUnavailable();
      const { attempt } = await this.store.start(actor, eventId, state, prepared.verifier, this.config.project);
      return { url: prepared.url, verifier: prepared.verifier, id: attempt.id, expiresAt: attempt.expiresAt };
    } finally { oauth.dispose(); }
  }
  async finish(actor: AdminActor, claimed: Awaited<ReturnType<AdminStore["claim"]>>, code?: string, error?: string) {
    let oauth: DriveOAuth | undefined;
    let secrets: DriveSecrets | undefined;
    let grant: { refreshToken: string } | undefined;
    try {
      if (error || !code) throw new BackendError(409, error === "access_denied" ? "DRIVE_CONSENT_DECLINED" : "DRIVE_OAUTH_FAILED", "Persetujuan Google belum selesai. Mulai koneksi baru jika ingin melanjutkan.");
      oauth = this.factories.oauth();
      grant = await oauth.exchange(code, claimed.verifier);
      secrets = this.factories.secrets();
      const version = await secrets.write(claimed.secretName, grant.refreshToken);
      await this.store.activate(actor, claimed.attempt, version);
    } catch (reason) {
      // An ambiguous database commit must not delete a credential that may already be active.
      await this.store.fail(claimed.attempt).catch(() => {});
      throw reason instanceof BackendError ? reason : driveUnavailable();
    } finally {
      if (grant) grant.refreshToken = "";
      oauth?.dispose();
      await secrets?.close().catch(() => {});
    }
  }
  async cleanup(limit = 25) {
    const secrets = this.factories.secrets();
    const result = { checked: 0, deletedOrAbsent: 0, failed: 0 };
    try {
      for (const candidate of await this.store.cleanupCandidates(limit)) {
        result.checked++;
        try { await secrets.remove(candidate.secretName); await this.store.secretDeleted(candidate.id); result.deletedOrAbsent++; }
        catch { result.failed++; }
      }
      return result;
    } finally { await secrets.close().catch(() => {}); }
  }
}

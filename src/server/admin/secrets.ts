import "server-only";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { BackendError } from "../errors";

export interface DriveSecrets {
  write(name: string, refreshToken: string): Promise<string>;
  remove(name: string): Promise<void>;
  close(): Promise<void>;
}
const storageFailed = () => new BackendError(503, "DRIVE_SECRET_FAILED", "Credential Drive belum dapat disimpan di secret manager. Koneksi baru belum diaktifkan.", 30);

export class GoogleDriveSecrets implements DriveSecrets {
  private client?: SecretManagerServiceClient;
  constructor(private readonly project: string, client?: SecretManagerServiceClient) { this.client = client; }
  private resource(name: string) {
    if (!name.startsWith(`projects/${this.project}/secrets/wcm-drive-`) || !/^[0-9a-f-]{36}$/.test(name.slice(`projects/${this.project}/secrets/wcm-drive-`.length))) throw storageFailed();
    return this.client ??= new SecretManagerServiceClient({ fallback: true });
  }
  async write(name: string, refreshToken: string) {
    if (!refreshToken || refreshToken.length > 16384) throw storageFailed();
    const client = this.resource(name);
    const payload = Buffer.from(JSON.stringify({ refreshToken }), "utf8");
    try {
      const secretId = name.split("/").at(-1)!;
      const [created] = await client.createSecret({ parent: `projects/${this.project}`, secretId, secret: { replication: { automatic: {} }, labels: { app: "wed-cap-moment" } } }, { timeout: 15000, retry: null });
      const canonical = created.name;
      if (!canonical || canonical !== name && !new RegExp(`^projects/[0-9]+/secrets/${secretId}$`).test(canonical)) throw storageFailed();
      const [version] = await client.addSecretVersion({ parent: name, payload: { data: payload } }, { timeout: 15000, retry: null });
      const prefix = [canonical, name].map(parent => `${parent}/versions/`).find(parent => version.name?.startsWith(parent));
      const number = prefix ? version.name!.slice(prefix.length) : "";
      if (!/^\d+$/.test(number)) throw storageFailed();
      // Google may canonicalize the project ID to its number; retain the configured project alias.
      return `${name}/versions/${number}`;
    } catch { throw storageFailed(); }
    finally { payload.fill(0); }
  }
  async remove(name: string) {
    const client = this.resource(name);
    try { await client.deleteSecret({ name }, { timeout: 15000, retry: null }); }
    catch (reason) { if ((reason as { code?: number })?.code !== 5 && (reason as { code?: number })?.code !== 404) throw storageFailed(); }
  }
  async close() { await this.client?.close(); }
}

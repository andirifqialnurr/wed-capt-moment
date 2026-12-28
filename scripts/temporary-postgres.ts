import EmbeddedPostgres from "embedded-postgres";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function temporaryPostgres() {
  const port = await new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") { server.close(); reject(new Error("Port PostgreSQL tidak tersedia.")); return; }
      server.close(error => error ? reject(error) : resolve(address.port));
    });
  });
  const directory = await mkdtemp(join(tmpdir(), "wcm-postgres-"));
  const password = randomBytes(24).toString("hex");
  const instance = new EmbeddedPostgres({
    databaseDir: directory, user: "postgres", password, port, persistent: false,
    authMethod: "scram-sha-256", autoRehydrateSymlinks: true, createPostgresUser: false,
    postgresFlags: ["-h", "127.0.0.1", "-k", directory], onLog: () => {}, onError: () => {},
  });
  try { await instance.initialise(); await instance.start(); }
  catch (error) { await rm(directory, { recursive: true, force: true }); throw error; }
  return { url: `postgresql://postgres:${password}@127.0.0.1:${port}/postgres`, stop: () => instance.stop() };
}

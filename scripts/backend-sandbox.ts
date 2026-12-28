import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { temporaryPostgres } from "./temporary-postgres";
import { connectDatabase } from "../src/server/db/client";
import { migrateDatabase } from "../src/server/db/migrate";
import { seedDemoEvent } from "../src/server/db/seed";
import { events } from "../src/server/db/schema";
import { randomBytes } from "node:crypto";

await access(".next/BUILD_ID").catch(() => { throw new Error("Jalankan bun run build sebelum membuka sandbox."); });
const port = Number(process.env.BACKEND_SANDBOX_PORT || 3020);
if (!Number.isInteger(port) || port < 1024 || port > 65535 || port === 3000) throw new Error("Gunakan port sandbox 1024–65535 selain 3000.");
const pg = await temporaryPostgres();
let connection: ReturnType<typeof connectDatabase> | undefined;
let child: ReturnType<typeof spawn> | undefined;
let stopping: Promise<void> | undefined;
function stop() {
  return stopping ??= (async () => {
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      const exited = new Promise<void>(resolve => child!.once("exit", () => resolve()));
      child.kill("SIGTERM");
      await exited;
    }
    await connection?.client.end({ timeout: 5 });
    await pg.stop();
  })();
}
process.once("SIGINT", () => { void stop(); });
process.once("SIGTERM", () => { void stop(); });
try {
  await migrateDatabase(pg.url, true);
  connection = connectDatabase(pg.url, true);
  const password = randomBytes(24).toString("hex");
  await connection.client.unsafe(`CREATE ROLE wcm_sandbox LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
  await connection.client`GRANT wcm_backend TO wcm_sandbox`;
  await seedDemoEvent(connection.db);
  if (process.argv.includes("--open-reservations")) await connection.db.update(events).set({ uploadEnabled: true, opensAt: new Date(Date.now() - 60000), closesAt: new Date(Date.now() + 3600000) }).where(eq(events.slug, "alya-raka"));
  const url = new URL(pg.url); url.username = "wcm_sandbox"; url.password = password;
  const origin = `http://127.0.0.1:${port}`;
  console.log(`Sandbox backend: ${origin}\nPostgreSQL sementara, data dihapus saat berhenti. UI tetap demo lokal.\nAPI hanya menerima metadata/reservasi, bukan file atau Google Drive.\nOrigin untuk POST: ${origin}. Tekan Ctrl+C untuk berhenti.`);
  child = spawn("bun", ["--bun", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], { env: { ...process.env, NODE_ENV: "production", DATABASE_URL: url.toString(), APP_ORIGIN: origin, BACKEND_ENV: "local" }, stdio: "inherit" });
  const code = await new Promise<number>(resolve => { child!.once("exit", code => resolve(code || 0)); child!.once("error", () => resolve(1)); });
  if (code) process.exitCode = code;
} finally { await stop(); }

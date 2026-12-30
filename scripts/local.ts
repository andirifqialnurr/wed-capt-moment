import { mkdir, readFile, writeFile, chmod } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { createClient } from "@supabase/supabase-js";
import { connectDatabase, verifyRuntimeRole } from "../src/server/db/client";
import { migrateDatabase } from "../src/server/db/migrate";
import { seedDemoEvent } from "../src/server/db/seed";
import { eventAdmins, events } from "../src/server/db/schema";
import { eq } from "drizzle-orm";

let stage = "startup";
const root = ".local";
const project = "wed-cap-moment-local";
const excluded = "studio,imgproxy,realtime,edge-runtime,logflare,vector,supavisor,mailpit,postgres-meta";
async function capture(args: string[]) {
  const child = spawn(args[0], args.slice(1), { stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  child.stdout.on("data", data => { stdout += data; });
  child.stderr.resume();
  const code = await new Promise<number | null>((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); });
  if (code !== 0) throw new Error("Local command failed");
  return stdout;
}
async function save(path: string, data: unknown) {
  await writeFile(path, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 }); await chmod(path, 0o600);
}
async function bindLoopback() {
  const context = JSON.parse(await capture(["docker", "context", "inspect"]));
  const endpoint = new URL(context[0].Endpoints.docker.Host);
  if (endpoint.protocol !== "unix:") throw new Error("Local Unix Docker context required");
  const api = (method: string, path: string, body?: unknown) => new Promise<unknown>((resolve, reject) => {
    const req = request({ socketPath: endpoint.pathname, path, method, headers: { "Content-Type": Buffer.isBuffer(body) ? "application/x-tar" : "application/json" } }, response => {
      let data = ""; response.on("data", chunk => { data += chunk; }); response.on("end", () => {
        if ((response.statusCode || 500) >= 300) return reject(new Error("Docker operation failed"));
        resolve(data ? JSON.parse(data) : null);
      });
    }); req.on("error", reject); req.end(Buffer.isBuffer(body) ? body : body ? JSON.stringify(body) : undefined);
  });
  for (const service of ["db", "kong"]) {
    let archive: Buffer | undefined;
    const name = `supabase_${service}_${project}`;
    const [container] = JSON.parse(await capture(["docker", "inspect", name]));
    const bindings = container.HostConfig.PortBindings as Record<string, { HostIp: string; HostPort: string }[]>;
    if (Object.values(bindings).every(items => items.every(item => item.HostIp === "127.0.0.1"))) continue;
    for (const items of Object.values(bindings)) for (const item of items) item.HostIp = "127.0.0.1";
    if (service === "kong") {
      const copy = spawn("docker", ["cp", `${name}:/home/kong/.`, "-"], { stdio: ["ignore", "pipe", "ignore"] });
      const chunks: Buffer[] = []; copy.stdout.on("data", chunk => chunks.push(chunk));
      if (await new Promise(resolve => copy.once("exit", resolve)) !== 0) throw new Error("Archive unavailable");
      archive = Buffer.concat(chunks);
    }
    await api("POST", `/containers/${name}/stop?t=10`);
    await api("DELETE", `/containers/${name}`);
    const networks = Object.fromEntries(Object.keys(container.NetworkSettings.Networks).map(network => [network, { Aliases: [name] }]));
    await api("POST", `/containers/create?name=${name}`, { ...container.Config, HostConfig: container.HostConfig, NetworkingConfig: { EndpointsConfig: networks } });
    if (archive) await api("PUT", `/containers/${name}/archive?path=/home/kong`, archive);
    await api("POST", `/containers/${name}/start`);
  }
}
async function setup() {
  await mkdir(root, { recursive: true, mode: 0o700 });
  await capture(["bun", "--bun", "node_modules/supabase/dist/supabase.js", "start", "-x", excluded]);
  stage = "loopback";
  await bindLoopback();
  await capture(["docker", "restart", `supabase_auth_${project}`, `supabase_rest_${project}`, `supabase_storage_${project}`]);
  await new Promise(resolve => setTimeout(resolve, 5000));
  stage = "status";
  let status: Record<string, string> | undefined;
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const candidate = JSON.parse(await capture(["bun", "--bun", "node_modules/supabase/dist/supabase.js", "status", "-o", "json"]));
      if ((await fetch(`${candidate.API_URL}/auth/v1/health`, { signal: AbortSignal.timeout(2000) })).ok) { status = candidate; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  if (!status) throw new Error("Local services not ready");
  const api = new URL(status.API_URL); const database = new URL(status.DB_URL);
  if (![api.hostname, database.hostname].every(host => ["127.0.0.1", "localhost"].includes(host)) || Number(database.port) !== 54342) throw new Error("Unexpected local endpoints");
  stage = "migration";
  await migrateDatabase(status.DB_URL, true);
  stage = "database-role";
  const operator = connectDatabase(status.DB_URL, true);
  try {
    let local: { password: string; email: string; databasePassword: string };
    try { local = JSON.parse(await readFile(`${root}/credentials.json`, "utf8")); }
    catch { local = { email: "organizer@wed-cap.localhost", password: randomBytes(24).toString("base64url"), databasePassword: randomBytes(32).toString("hex") }; await save(`${root}/credentials.json`, local); }
    if (!/^[0-9a-f]{64}$/.test(local.databasePassword) || local.email !== "organizer@wed-cap.localhost" || typeof local.password !== "string" || local.password.length < 12) throw new Error("Invalid local credential configuration");
    await operator.client.unsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wcm_local') THEN CREATE ROLE wcm_local LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS; END IF; END $$`);
    await operator.client.unsafe(`ALTER ROLE wcm_local PASSWORD '${local.databasePassword}'`);
    await operator.client`GRANT wcm_backend TO wcm_local`;
    const runtimeUrl = new URL(status.DB_URL); runtimeUrl.username = "wcm_local"; runtimeUrl.password = local.databasePassword;
    const runtime = connectDatabase(runtimeUrl.toString(), true);
    try { await verifyRuntimeRole(runtime.db); await seedDemoEvent(runtime.db); } finally { await runtime.client.end({ timeout: 5 }); }
    const supabase = createClient(status.API_URL, status.SERVICE_ROLE_KEY || status.SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    stage = "auth";
    const listed = await supabase.auth.admin.listUsers({ perPage: 1000 });
    if (listed.error) { console.error(JSON.stringify({ authStatus: listed.error.status, code: listed.error.code })); throw new Error("Auth unavailable"); }
    let user = listed.data.users.find(user => user.email === local.email);
    if (!user) {
      const created = await supabase.auth.admin.createUser({ email: local.email, password: local.password, email_confirm: true });
      if (created.error || !created.data.user) { console.error(JSON.stringify({ authCreateStatus: created.error?.status, code: created.error?.code })); throw new Error("Local account could not be created"); }
      user = created.data.user;
    }
    const [event] = await operator.db.select().from(events).where(eq(events.slug, "alya-raka"));
    await operator.db.insert(eventAdmins).values({ eventId: event.id, userId: user.id, role: "owner" }).onConflictDoNothing();
    stage = "storage";
    const buckets = await supabase.storage.listBuckets(); if (buckets.error) throw new Error("Storage unavailable");
    for (const id of ["wcm-staging", "wcm-media"]) if (!buckets.data.some(bucket => bucket.id === id)) {
      const result = await supabase.storage.createBucket(id, { public: false, fileSizeLimit: 10485760, allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"] });
      if (result.error) throw new Error("Private bucket unavailable");
    }
    await save(`${root}/runtime.json`, { DATABASE_URL: runtimeUrl.toString(), APP_ORIGIN: "http://127.0.0.1:3020", BACKEND_ENV: "local", SUPABASE_URL: status.API_URL, SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY, GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", GOOGLE_REDIRECT_URI: "", GOOGLE_SECRET_MANAGER_PROJECT_ID: "" });
    console.log("Stack lokal siap: Auth/API 127.0.0.1:54341, PostgreSQL 127.0.0.1:54342. Dua bucket privat tersedia.");
    console.log("Kredensial akun lokal ada di .local/credentials.json (buka sendiri, jangan bagikan). Tidak ada credential Google yang disalin.");
  } finally { await operator.client.end({ timeout: 5 }); }
}
try {
  const command = process.argv[2];
  if (command === "up") await setup();
  else if (command === "stop") { await capture(["bun", "--bun", "node_modules/supabase/dist/supabase.js", "stop"]); console.log("Stack dihentikan; volume/data dipertahankan."); }
  else if (command === "app") {
    const env = JSON.parse(await readFile(`${root}/runtime.json`, "utf8"));
    const child = spawn("bun", ["--bun", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3020"], { env: { ...process.env, ...env }, stdio: "inherit" });
    for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => child.kill(signal));
    process.exitCode = await new Promise<number>(resolve => child.once("exit", code => resolve(code ?? 1)));
  } else throw new Error("Unknown command");
} catch {
  console.error(`Tahap lokal gagal: ${stage}.`);
  console.error("Operasi lokal gagal. Periksa Docker, port 54341/54342, dan kesiapan layanan. Detail/credential tidak dicetak. Tidak menghapus volume atau mengubah .env.");
  process.exitCode = 1;
}

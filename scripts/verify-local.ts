import { readFile } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createClient } from "@supabase/supabase-js";
import { TOTP } from "otpauth";
import sharp from "sharp";
import { eq } from "drizzle-orm";
import { connectDatabase } from "../src/server/db/client";
import { eventAdmins, events } from "../src/server/db/schema";

const output = await new Promise<string>((resolve, reject) => {
  const child = spawn("bun", ["--bun", "node_modules/supabase/dist/supabase.js", "status", "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] });
  let text = ""; child.stdout.on("data", data => { text += data; }); child.on("error", reject); child.on("exit", code => code === 0 ? resolve(text) : reject(new Error("Local stack unavailable")));
});
const status = JSON.parse(output);
const config = JSON.parse(await readFile(".local/runtime.json", "utf8"));
if (new URL(status.API_URL).hostname !== "127.0.0.1" || config.APP_ORIGIN !== "http://127.0.0.1:3020") throw new Error("Local endpoints required");
const operator = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const db = connectDatabase(status.DB_URL, true);
const password = randomBytes(24).toString("hex");
const email = `verify-${randomUUID()}@wed-cap.localhost`;
let userId: string | undefined;
let app: ReturnType<typeof spawn> | undefined;
const object = `verification/${randomUUID()}.png`;
const jar = new Map<string, string>();
async function api(path: string, body?: unknown) {
  const response = await fetch(`${config.APP_ORIGIN}/api/admin/${path}`, { method: body ? "POST" : "GET", headers: { Origin: config.APP_ORIGIN, Cookie: [...jar].map(([key, value]) => `${key}=${value}`).join("; "), ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  for (const cookie of response.headers.getSetCookie()) { const first = cookie.split(";")[0]; const i = first.indexOf("="); jar.set(first.slice(0, i), first.slice(i + 1)); }
  if (!response.ok) throw new Error("Local admin request failed");
  return (await response.json()).data;
}
try {
  await new Promise<void>((resolve, reject) => {
    const listener = createServer(); listener.once("error", reject);
    listener.listen(3020, "127.0.0.1", () => listener.close(() => resolve()));
  });
  const created = await operator.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error("Test account unavailable");
  userId = created.data.user.id;
  const [event] = await db.db.select().from(events).where(eq(events.slug, "alya-raka"));
  await db.db.insert(eventAdmins).values({ eventId: event.id, userId, role: "owner" });
  app = spawn("bun", ["--bun", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3020"], { env: { ...process.env, ...config }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) { if (app.exitCode !== null) throw new Error("Port 3020 unavailable"); if (await fetch(`${config.APP_ORIGIN}/icon.svg`).then(r => r.ok).catch(() => false)) break; await new Promise(resolve => setTimeout(resolve, 100)); }
  await api("login", { email, password });
  if ((await api("session")).stage !== "mfa") throw new Error("MFA gate missing");
  const enrolled = await api("mfa/enroll", {});
  const code = new TOTP({ secret: enrolled.manualKey }).generate();
  await api("mfa/verify", { factorId: enrolled.factorId, code });
  if ((await api("session")).stage !== "ready") throw new Error("MFA not verified");
  const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#243d34" } }).png().toBuffer();
  const uploaded = await operator.storage.from("wcm-staging").upload(object, bytes, { contentType: "image/png", upsert: false });
  if (uploaded.error) throw new Error("Storage write failed");
  const downloaded = await operator.storage.from("wcm-staging").download(object);
  if (downloaded.error || !Buffer.from(await downloaded.data.arrayBuffer()).equals(bytes)) throw new Error("Storage bytes differ");
  const anonymous = createClient(status.API_URL, status.PUBLISHABLE_KEY, { auth: { persistSession: false } });
  if (!(await anonymous.storage.from("wcm-staging").download(object)).error) throw new Error("Bucket is not private");
  await api("logout", {});
  console.log("PASS: Next.js + PostgreSQL + Supabase Auth nyata lokal, login, MFA/TOTP, logout, binary storage roundtrip, akses anonim ditolak. Tidak menguji upload tamu atau Drive.");
} catch {
  console.error("Verifikasi lokal gagal; credential dan respons provider tidak dicetak."); process.exitCode = 1;
} finally {
  if (app?.pid && app.exitCode === null) { const exited = new Promise<void>(resolve => app!.once("exit", () => resolve())); app.kill("SIGTERM"); await exited; }
  await operator.storage.from("wcm-staging").remove([object]);
  if (userId) { await db.db.delete(eventAdmins).where(eq(eventAdmins.userId, userId)); await operator.auth.admin.deleteUser(userId); }
  await db.client.end({ timeout: 5 });
}

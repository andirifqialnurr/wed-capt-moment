import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { localStorageConfig, mediaKeys, PrivateMediaStorage } from "../src/server/media/storage";
import { normalizeImage } from "../src/server/media/normalize";

try {
  const text = await new Promise<string>((resolve, reject) => {
    const child = spawn("bun", ["--bun", "node_modules/supabase/dist/supabase.js", "status", "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] });
    let output = ""; child.stdout.on("data", data => { output += data; }); child.once("error", reject); child.once("exit", code => code === 0 ? resolve(output) : reject(new Error("Local stack unavailable")));
  });
  const status = JSON.parse(text);
  const config = localStorageConfig({ BACKEND_ENV: "local", SUPABASE_URL: status.API_URL, SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY });
  const storage = new PrivateMediaStorage(config);
  const keys = mediaKeys(randomUUID(), randomUUID());
  const operator = createClient(config.url, config.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const input = await sharp({ create: { width: 60, height: 30, channels: 3, background: "#243d34" } }).png().withMetadata().toBuffer();
    await storage.putOriginal(keys.original, input, "image/png");
    const received = await storage.read(keys.original, "original");
    if (!received.equals(input)) throw new Error("Input bytes differ");
    let duplicateRejected = false;
    try { await storage.putOriginal(keys.original, input, "image/png"); } catch { duplicateRejected = true; }
    if (!duplicateRejected) throw new Error("Overwrite was accepted");
    const normalized = await normalizeImage(received, "image/png");
    await storage.putNormalized(keys, normalized);
    const result = await storage.read(keys.photo, "photo.jpg");
    const thumbnail = await storage.read(keys.thumbnail, "thumbnail.jpg");
    if (!result.equals(normalized.photo) || !thumbnail.equals(normalized.thumbnail)) throw new Error("Output bytes differ");
    const metadata = await sharp(result).metadata();
    if (metadata.format !== "jpeg" || metadata.exif || metadata.icc || metadata.xmp) throw new Error("Output metadata contract failed");
    const anonymous = createClient(config.url, status.PUBLISHABLE_KEY, { auth: { persistSession: false } });
    if (!(await anonymous.storage.from("wcm-media").download(keys.photo)).error) throw new Error("Anonymous access accepted");
    console.log("PASS: storage Docker privat → decoder server → JPEG/thumbnail privat; byte roundtrip, metadata dihapus, overwrite dan akses anonim ditolak. Bukan upload tamu atau sinkronisasi Drive.");
  } finally {
    const results = await Promise.all([operator.storage.from("wcm-staging").remove([keys.original]), operator.storage.from("wcm-media").remove([keys.photo, keys.thumbnail])]);
    if (results.some(result => result.error)) throw new Error("Fixture cleanup failed");
  }
} catch {
  console.error("Verifikasi adapter media lokal gagal. Token, signed URL, dan detail provider tidak dicetak.");
  process.exitCode = 1;
}

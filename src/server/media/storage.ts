import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { BackendError } from "../errors";
import { MAX_INPUT_BYTES } from "../contracts";
import { MAX_OUTPUT_BYTES, MAX_THUMBNAIL_BYTES, type ImageMime, type normalizeImage } from "./normalize";

const unavailable = () => new BackendError(503, "MEDIA_STORAGE_UNAVAILABLE", "Penyimpanan media privat belum tersedia. File belum dinyatakan tersimpan.");
export type LocalStorageConfig = { url: string; serviceKey: string };
export function localStorageConfig(env: Record<string, string | undefined> = process.env): LocalStorageConfig {
  let url: URL;
  try { url = new URL(env.SUPABASE_URL || ""); } catch { throw unavailable(); }
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (env.BACKEND_ENV !== "local" || url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname) || url.username || url.password || url.pathname !== "/" || url.search || url.hash || serviceKey.length < 32 || serviceKey.length > 4096 || /\s/.test(serviceKey)) throw unavailable();
  return { url: url.origin, serviceKey };
}
export function mediaKeys(uploadId: string, generation: string) {
  if (!z.uuid().safeParse(uploadId).success || !z.uuid().safeParse(generation).success) throw unavailable();
  const prefix = `${uploadId}/${generation}`;
  return { original: `${prefix}/original`, photo: `${prefix}/photo.jpg`, thumbnail: `${prefix}/thumbnail.jpg` };
}
function keyValid(key: string, kind: "original" | "photo.jpg" | "thumbnail.jpg") {
  const pieces = key.split("/");
  if (pieces.length !== 3 || !z.uuid().safeParse(pieces[0]).success || !z.uuid().safeParse(pieces[1]).success || pieces[2] !== kind) throw unavailable();
}
export class PrivateMediaStorage {
  private readonly client: Pick<SupabaseClient, "storage">;
  constructor(private readonly config: LocalStorageConfig, client?: Pick<SupabaseClient, "storage">, private readonly fetcher: typeof fetch = fetch) {
    // Validate injected configuration too; cloud storage needs a separate production adapter.
    localStorageConfig({ BACKEND_ENV: "local", SUPABASE_URL: config.url, SUPABASE_SERVICE_ROLE_KEY: config.serviceKey });
    this.client = client ?? createClient(config.url, config.serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15000), cache: "no-store" }) } });
  }
  async assertPrivate() {
    try {
      const result = await this.client.storage.listBuckets();
      if (result.error) throw unavailable();
      for (const name of ["wcm-staging", "wcm-media"]) {
        const bucket = result.data.find(bucket => bucket.id === name);
        if (!bucket || bucket.public || !bucket.file_size_limit || Number(bucket.file_size_limit) > MAX_INPUT_BYTES) throw unavailable();
      }
    } catch { throw unavailable(); }
  }
  async putOriginal(key: string, bytes: Uint8Array, mime: ImageMime) {
    keyValid(key, "original");
    if (!["image/jpeg", "image/png", "image/webp"].includes(mime) || !bytes.byteLength || bytes.byteLength > MAX_INPUT_BYTES) throw new BackendError(413, "MEDIA_INPUT_SIZE", "Ukuran atau tipe input penyimpanan tidak sesuai.");
    await this.put("wcm-staging", key, bytes, mime);
  }
  private async put(bucket: string, key: string, bytes: Uint8Array, contentType: string) {
    try {
      await this.assertPrivate();
      const result = await this.client.storage.from(bucket).upload(key, bytes, { contentType, upsert: false, cacheControl: "0" });
      if (result.error) throw unavailable();
    } catch { throw unavailable(); }
  }
  async putNormalized(keys: ReturnType<typeof mediaKeys>, image: Awaited<ReturnType<typeof normalizeImage>>) {
    keyValid(keys.photo, "photo.jpg"); keyValid(keys.thumbnail, "thumbnail.jpg");
    if (keys.photo.slice(0, keys.photo.lastIndexOf("/")) !== keys.thumbnail.slice(0, keys.thumbnail.lastIndexOf("/"))) throw unavailable();
    for (const [bytes, max] of [[image.photo, MAX_OUTPUT_BYTES], [image.thumbnail, MAX_THUMBNAIL_BYTES]] as const) {
      if (!bytes.byteLength || bytes.byteLength > max || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw unavailable();
    }
    await this.put("wcm-media", keys.photo, image.photo, "image/jpeg");
    await this.put("wcm-media", keys.thumbnail, image.thumbnail, "image/jpeg");
    return { photoKey: keys.photo, thumbnailKey: keys.thumbnail, bytes: image.photo.byteLength, thumbnailBytes: image.thumbnail.byteLength };
  }
  async read(key: string, kind: "original" | "photo.jpg" | "thumbnail.jpg") {
    keyValid(key, kind);
    const bucket = kind === "original" ? "wcm-staging" : "wcm-media";
    const max = kind === "original" ? MAX_INPUT_BYTES : kind === "photo.jpg" ? MAX_OUTPUT_BYTES : MAX_THUMBNAIL_BYTES;
    try {
      await this.assertPrivate();
      const signed = await this.client.storage.from(bucket).createSignedUrl(key, 30);
      if (signed.error || !signed.data?.signedUrl) throw unavailable();
      const url = new URL(signed.data.signedUrl);
      if (url.origin !== this.config.url || url.pathname !== `/storage/v1/object/sign/${bucket}/${key}`) throw unavailable();
      const response = await this.fetcher(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (!response.ok || !response.body) throw unavailable();
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = []; let size = 0;
      try {
        while (true) {
          const part = await reader.read(); if (part.done) break;
          size += part.value.byteLength;
          if (size > max) { await reader.cancel(); throw unavailable(); }
          chunks.push(part.value);
        }
      } finally { reader.releaseLock(); }
      if (!size) throw unavailable();
      return Buffer.concat(chunks, size);
    } catch { throw unavailable(); }
  }
  async remove(key: string, kind: "original" | "photo.jpg" | "thumbnail.jpg") {
    keyValid(key, kind);
    try {
      await this.assertPrivate();
      const result = await this.client.storage.from(kind === "original" ? "wcm-staging" : "wcm-media").remove([key]);
      if (result.error) throw unavailable();
    } catch { throw unavailable(); }
  }
}

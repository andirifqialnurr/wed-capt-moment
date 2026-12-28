import "server-only";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { backendConfig, cookieName } from "./config";
import { getDatabase } from "./db/client";
import { BackendError, unavailable } from "./errors";
import { Foundation } from "./foundation";

type Config = ReturnType<typeof backendConfig>;
type Result = { data: unknown; status?: number; cookie?: { publicId: string; token: string; expiresAt: Date } };

export function requireOrigin(request: Request, origin: string) {
  if (request.headers.get("origin") !== origin || request.headers.get("sec-fetch-site") === "cross-site") throw new BackendError(403, "ORIGIN_REJECTED", "Permintaan harus berasal dari website acara.");
}

export async function readJson(request: Request, empty = false) {
  const limit = 8192;
  const declared = request.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > limit)) throw new BackendError(413, "BODY_TOO_LARGE", "Isi permintaan terlalu besar.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  if (reader) try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) { await reader.cancel(); throw new BackendError(413, "BODY_TOO_LARGE", "Isi permintaan terlalu besar."); }
      chunks.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  if (!size && empty) return {};
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") throw new BackendError(415, "JSON_REQUIRED", "Endpoint ini hanya menerima metadata JSON, bukan file foto.");
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new BackendError(422, "INVALID_JSON", "JSON tidak valid."); }
}

export async function api(request: NextRequest, mutate: boolean, action: (service: Foundation, config: Config) => Promise<Result>) {
  const requestId = randomUUID();
  const headers = { "Cache-Control": "private, no-store", Pragma: "no-cache", Vary: "Cookie, Origin", "X-Request-Id": requestId, "X-Content-Type-Options": "nosniff" };
  try {
    const config = backendConfig();
    if (mutate) requireOrigin(request, config.origin);
    const result = await action(new Foundation(await getDatabase(), config.sessionTtl), config);
    const response = NextResponse.json({ data: result.data, requestId }, { status: result.status || 200, headers });
    if (result.cookie) response.cookies.set(cookieName(result.cookie.publicId, config.local), result.cookie.token, {
      httpOnly: true, secure: !config.local || config.origin.startsWith("https:"), sameSite: "lax", path: "/",
      expires: result.cookie.expiresAt,
      maxAge: Math.max(1, Math.min(config.sessionTtl, Math.floor((result.cookie.expiresAt.getTime() - Date.now()) / 1000))),
    });
    return response;
  } catch (reason) {
    const error = reason instanceof BackendError ? reason : unavailable();
    if (!(reason instanceof BackendError)) console.error(JSON.stringify({ event: "backend_request_failed", requestId }));
    return NextResponse.json({ code: error.code, message: error.message, requestId, retryable: error.status === 429 || error.status >= 500 }, {
      status: error.status, headers: { ...headers, ...(error.retryAfter ? { "Retry-After": String(error.retryAfter) } : {}) },
    });
  }
}

export function publicEvent(request: NextRequest, slug: string) {
  return api(request, false, async service => {
    const event = await service.event(slug);
    return { data: { slug: event.slug, publicId: event.publicId, title: event.title, maxPhotos: event.maxPhotos,
      reservations: { enabled: event.uploadEnabled, opensAt: event.opensAt.toISOString(), closesAt: event.closesAt.toISOString() },
      mediaUploadAvailable: false, driveConnected: false } };
  });
}

export function session(request: NextRequest, slug: string, rotate = false) {
  return api(request, true, async (service, config) => {
    if (!z.object({}).strict().safeParse(await readJson(request, true)).success) throw new BackendError(422, "INVALID_REQUEST", "Endpoint sesi tidak menerima identitas dari browser.");
    const event = await service.event(slug);
    const token = request.cookies.get(cookieName(event.publicId, config.local))?.value;
    const result = await service.session(slug, token, rotate);
    return { data: { expiresAt: result.account.expiresAt.toISOString(), quota: result.quota, mediaUploadAvailable: false, driveConnected: false },
      cookie: { publicId: event.publicId, token: result.token, expiresAt: result.account.expiresAt } };
  });
}

export function quota(request: NextRequest, slug: string) {
  return api(request, false, async (service, config) => {
    const event = await service.event(slug);
    return { data: await service.quota(slug, request.cookies.get(cookieName(event.publicId, config.local))?.value) };
  });
}

export function reserve(request: NextRequest, slug: string) {
  return api(request, true, async (service, config) => {
    const input = await readJson(request);
    const event = await service.event(slug);
    const result = await service.reserve(slug, request.cookies.get(cookieName(event.publicId, config.local))?.value, request.headers.get("Idempotency-Key") || "", input);
    return { data: result, status: result.replayed ? 200 : 201 };
  });
}

export function upload(request: NextRequest, id: string, cancel = false) {
  return api(request, cancel, async (service, config) => {
    if (!z.uuid().safeParse(id).success) throw new BackendError(404, "NOT_FOUND", "Data tidak tersedia.");
    if (cancel && !z.object({}).strict().safeParse(await readJson(request, true)).success) throw new BackendError(422, "INVALID_REQUEST", "Permintaan pembatalan tidak valid.");
    return { data: await service.upload(id, publicId => request.cookies.get(cookieName(publicId, config.local))?.value, cancel) };
  });
}

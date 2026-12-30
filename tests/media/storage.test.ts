import { expect, test, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { localStorageConfig, mediaKeys, PrivateMediaStorage } from "../../src/server/media/storage";
import { MAX_THUMBNAIL_BYTES } from "../../src/server/media/normalize";

const config = { url: "http://127.0.0.1:54341", serviceKey: "fixture-service-key-not-real-0000000000" };
const keys = mediaKeys(randomUUID(), randomUUID());
function fixture(options: { public?: boolean; fail?: boolean; external?: boolean } = {}) {
  const upload = vi.fn(async () => ({ data: {}, error: options.fail ? { message: "fixture-private-credential" } : null }));
  const remove = vi.fn(async () => ({ data: [], error: null }));
  const client = { storage: {
    listBuckets: async () => ({ data: ["wcm-staging", "wcm-media"].map(id => ({ id, public: options.public || false, file_size_limit: 10485760 })), error: null }),
    from: (bucket: string) => ({ upload, remove, createSignedUrl: async (key: string) => ({ data: { signedUrl: `${options.external ? "https://external.invalid" : config.url}/storage/v1/object/sign/${bucket}/${key}?token=fixture` }, error: null }) }),
  } } as unknown as Pick<SupabaseClient, "storage">;
  const fetcher = vi.fn<typeof fetch>(async () => new Response(new Uint8Array([255, 216, 255])));
  return { upload, remove, fetcher, storage: new PrivateMediaStorage(config, client, fetcher) };
}
test.each(["../original", "/absolute", `${randomUUID()}/../original`, `${randomUUID()}/${randomUUID()}/other`])("rejects unmanaged keys before provider calls", async key => {
  const { storage, upload } = fixture();
  await expect(storage.putOriginal(key, new Uint8Array([1]), "image/png")).rejects.toMatchObject({ code: "MEDIA_STORAGE_UNAVAILABLE" });
  expect(upload).not.toHaveBeenCalled();
});
test("local adapter cannot be silently enabled for remote or production storage", () => {
  expect(() => localStorageConfig({ BACKEND_ENV: "production", SUPABASE_URL: config.url, SUPABASE_SERVICE_ROLE_KEY: config.serviceKey })).toThrow();
  expect(() => localStorageConfig({ BACKEND_ENV: "local", SUPABASE_URL: "https://cloud.example", SUPABASE_SERVICE_ROLE_KEY: config.serviceKey })).toThrow();
  expect(localStorageConfig({ BACKEND_ENV: "local", SUPABASE_URL: config.url, SUPABASE_SERVICE_ROLE_KEY: config.serviceKey }).url).toBe(config.url);
});
test("private input upload is immutable and uses the staging bucket contract", async () => {
  const { storage, upload } = fixture();
  await storage.putOriginal(keys.original, new Uint8Array([1]), "image/png");
  expect(upload).toHaveBeenCalledWith(keys.original, expect.any(Uint8Array), { contentType: "image/png", upsert: false, cacheControl: "0" });
});
test("public buckets prevent upload before any object is written", async () => {
  const { storage, upload } = fixture({ public: true });
  await expect(storage.putOriginal(keys.original, new Uint8Array([1]), "image/png")).rejects.toMatchObject({ code: "MEDIA_STORAGE_UNAVAILABLE" });
  expect(upload).not.toHaveBeenCalled();
});
test("provider details are never returned as public errors", async () => {
  const { storage } = fixture({ fail: true });
  const error = await storage.putOriginal(keys.original, new Uint8Array([1]), "image/png").catch(error => error);
  expect(error.code).toBe("MEDIA_STORAGE_UNAVAILABLE"); expect(error.message).not.toContain("fixture-private-credential");
});
test("signed reads do not follow external provider destinations", async () => {
  const { storage, fetcher } = fixture({ external: true });
  await expect(storage.read(keys.original, "original")).rejects.toMatchObject({ code: "MEDIA_STORAGE_UNAVAILABLE" });
  expect(fetcher).not.toHaveBeenCalled();
});
test("reads return bytes and disable redirects/cache", async () => {
  const { storage, fetcher } = fixture();
  expect(await storage.read(keys.photo, "photo.jpg")).toEqual(Buffer.from([255, 216, 255]));
  expect(fetcher.mock.calls[0][1]).toMatchObject({ redirect: "error", cache: "no-store" });
});
test("oversized streams are stopped rather than accepted as a thumbnail", async () => {
  const { storage, fetcher } = fixture();
  let cancelled = false;
  fetcher.mockResolvedValueOnce(new Response(new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(MAX_THUMBNAIL_BYTES + 1)); }, cancel() { cancelled = true; } })));
  await expect(storage.read(keys.thumbnail, "thumbnail.jpg")).rejects.toMatchObject({ code: "MEDIA_STORAGE_UNAVAILABLE" });
  expect(cancelled).toBe(true);
});
test("removal is restricted to a validated generated key", async () => {
  const { storage, remove } = fixture();
  await storage.remove(keys.original, "original"); expect(remove).toHaveBeenCalledWith([keys.original]);
});

import "server-only";
import { z } from "zod";
import { unavailable } from "./errors";

export function backendConfig(env: Record<string, string | undefined> = process.env) {
  const parsed = z.object({
    DATABASE_URL: z.url(),
    APP_ORIGIN: z.url(),
    BACKEND_ENV: z.enum(["local", "production"]),
    SESSION_TTL_SECONDS: z.coerce.number().int().min(3600).max(31_536_000).default(2_592_000),
  }).safeParse(env);
  if (!parsed.success) throw unavailable();
  const { DATABASE_URL, APP_ORIGIN, BACKEND_ENV, SESSION_TTL_SECONDS } = parsed.data;
  const db = new URL(DATABASE_URL);
  const origin = new URL(APP_ORIGIN);
  if (!["postgres:", "postgresql:"].includes(db.protocol) || !db.hostname || !db.pathname.slice(1) || db.hash) throw unavailable();
  if ([...db.searchParams.keys()].some(key => key !== "sslmode") || db.searchParams.getAll("sslmode").length > 1) throw unavailable();
  if (origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) throw unavailable();
  const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if (BACKEND_ENV === "production" ? origin.protocol !== "https:" : !localHost || !["http:", "https:"].includes(origin.protocol)) throw unavailable();
  if (BACKEND_ENV === "local" && !["localhost", "127.0.0.1", "[::1]"].includes(db.hostname)) throw unavailable();
  if (BACKEND_ENV === "production" && db.searchParams.get("sslmode") !== "verify-full") throw unavailable();
  return { databaseUrl: DATABASE_URL, origin: origin.origin, local: BACKEND_ENV === "local", sessionTtl: SESSION_TTL_SECONDS };
}

export function cookieName(publicId: string, local: boolean) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(publicId) || publicId.length > 48) throw unavailable();
  return `${local ? "wcm-dev-" : "__Host-wcm-"}${publicId}`;
}

import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { resolve } from "node:path";

export async function migrateDatabase(url: string, local: boolean) {
  const client = postgres(url, { max: 1, prepare: false, idle_timeout: 0, connect_timeout: 5, ssl: local ? false : { rejectUnauthorized: true }, connection: { application_name: "wcm-migrations", statement_timeout: 120000, lock_timeout: 10000 }, onnotice: () => {} });
  try {
    await client`SELECT pg_advisory_lock(1986302721)`;
    await migrate(drizzle(client), { migrationsFolder: resolve("db/migrations") });
  } finally {
    await client`SELECT pg_advisory_unlock(1986302721)`.catch(() => {});
    await client.end({ timeout: 5 });
  }
}

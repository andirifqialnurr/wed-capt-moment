import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { backendConfig } from "../config";
import { unavailable } from "../errors";
import { sql } from "drizzle-orm";

export function connectDatabase(url: string, local: boolean) {
  const client = postgres(url, {
    max: 5, prepare: false, connect_timeout: 5, idle_timeout: 20,
    ssl: local ? false : { rejectUnauthorized: true },
    connection: { application_name: "wcm-backend", statement_timeout: 10000, lock_timeout: 5000 },
    onnotice: () => {},
  });
  return { client, db: drizzle(client, { schema }) };
}

export type Database = ReturnType<typeof connectDatabase>["db"];
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export async function verifyRuntimeRole(db: Database) {
  const rows = await db.execute(sql`SELECT rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolreplication,
    pg_has_role(current_user, 'wcm_backend', 'USAGE') AS backend_member,
    EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'wcm' AND nspowner = current_user::regrole) AS schema_owner
    FROM pg_roles WHERE rolname = current_user`);
  const role = rows[0];
  if (!role || !role.backend_member || role.rolsuper || role.rolbypassrls || role.rolcreatedb || role.rolcreaterole || role.rolreplication || role.schema_owner) throw unavailable();
}

const state = globalThis as typeof globalThis & { wcmBackend?: ReturnType<typeof connectDatabase> & { url: string; validation?: Promise<void> } };
export async function getDatabase() {
  const config = backendConfig();
  if (!state.wcmBackend) state.wcmBackend = { ...connectDatabase(config.databaseUrl, config.local), url: config.databaseUrl };
  if (state.wcmBackend.url !== config.databaseUrl) throw new Error("Restart server setelah mengubah konfigurasi database.");
  const connection = state.wcmBackend;
  if (!connection.validation) connection.validation = verifyRuntimeRole(connection.db).catch(error => { connection.validation = undefined; throw error; });
  await connection.validation;
  return connection.db;
}

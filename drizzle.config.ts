import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./db/migrations",
  ...(process.env.DATABASE_MIGRATION_URL ? { dbCredentials: { url: process.env.DATABASE_MIGRATION_URL } } : {}),
});

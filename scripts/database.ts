import { backendConfig } from "../src/server/config";
import { connectDatabase } from "../src/server/db/client";
import { migrateDatabase } from "../src/server/db/migrate";
import { seedDemoEvent } from "../src/server/db/seed";
import { Foundation } from "../src/server/foundation";

const command = process.argv[2];
try {
  if (command === "migrate") {
    if (!process.env.DATABASE_MIGRATION_URL) throw new Error("DATABASE_MIGRATION_URL wajib diisi untuk migrasi.");
    const config = backendConfig({ ...process.env, DATABASE_URL: process.env.DATABASE_MIGRATION_URL });
    await migrateDatabase(config.databaseUrl, config.local);
    console.log("Migrasi backend selesai.");
  } else if (command === "seed" || command === "cleanup") {
    const config = backendConfig();
    const { db, client } = connectDatabase(config.databaseUrl, config.local);
    try { console.log(command === "seed" ? await seedDemoEvent(db) : await new Foundation(db).cleanup()); }
    finally { await client.end({ timeout: 5 }); }
  } else throw new Error("Gunakan migrate, seed, atau cleanup.");
} catch {
  console.error("Operasi database gagal. Periksa konfigurasi, koneksi TLS, hak akun, dan migrasi. Kredensial tidak dicetak.");
  process.exitCode = 1;
}

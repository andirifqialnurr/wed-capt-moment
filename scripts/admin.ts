import { z } from "zod";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { backendConfig } from "../src/server/config";
import { connectDatabase, verifyRuntimeRole } from "../src/server/db/client";
import { adminAudits, driveAttempts, driveConnections, eventAdmins, events } from "../src/server/db/schema";
import { driveConfig } from "../src/server/admin/config";
import { AdminStore } from "../src/server/admin/store";
import { DriveConnections } from "../src/server/admin/drive";

const args = process.argv.slice(2);
const command = args.shift();
if (command === "--help" || args.includes("--help")) {
  console.log("bun run admin:grant --event <slug> --user-id <Supabase UUID> --role owner|moderator");
  console.log("bun run admin:revoke --event <slug> --user-id <Supabase UUID>");
  console.log("bun run admin:cleanup    Reconcile credential koneksi nonaktif; tidak menghapus file Drive.");
} else try {
  if (command === "cleanup") {
    if (args.length) throw new Error();
    const config = backendConfig();
    const connection = connectDatabase(config.databaseUrl, config.local);
    try {
      await verifyRuntimeRole(connection.db);
      const result = await new DriveConnections(new AdminStore(connection.db), driveConfig(config)).cleanup();
      console.log(JSON.stringify(result));
      if (result.failed) process.exitCode = 1;
    } finally { await connection.client.end({ timeout: 5 }); }
  } else if (command === "grant" || command === "revoke") {
    const values: Record<string, string> = {};
    for (let index = 0; index < args.length; index += 2) {
      const key = args[index];
      if (!["--event", "--user-id", "--role"].includes(key) || !args[index + 1] || key in values) throw new Error();
      values[key] = args[index + 1];
    }
    const slug = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).parse(values["--event"]);
    const userId = z.uuid().parse(values["--user-id"]);
    const role = z.enum(["owner", "moderator"]).parse(values["--role"] || "owner");
    if (!process.env.DATABASE_MIGRATION_URL) throw new Error();
    const config = backendConfig({ ...process.env, DATABASE_URL: process.env.DATABASE_MIGRATION_URL });
    const connection = connectDatabase(config.databaseUrl, config.local);
    try {
      await connection.db.transaction(async tx => {
        const [event] = await tx.select().from(events).where(eq(events.slug, slug)).for("update");
        if (!event) throw new Error();
        if (command === "grant") await tx.insert(eventAdmins).values({ eventId: event.id, userId, role }).onConflictDoUpdate({ target: [eventAdmins.eventId, eventAdmins.userId], set: { role, revokedAt: null } });
        else await tx.update(eventAdmins).set({ revokedAt: sql`clock_timestamp()` }).where(and(eq(eventAdmins.eventId, event.id), eq(eventAdmins.userId, userId), isNull(eventAdmins.revokedAt)));
        if (command === "revoke" || role !== "owner") {
          await tx.update(driveAttempts).set({ status: "superseded" }).where(and(eq(driveAttempts.eventId, event.id), eq(driveAttempts.ownerId, userId), inArray(driveAttempts.status, ["pending", "exchanging"])));
          await tx.update(driveConnections).set({ status: "disconnected", retiredAt: sql`clock_timestamp()` }).where(and(eq(driveConnections.eventId, event.id), eq(driveConnections.ownerId, userId), inArray(driveConnections.status, ["pending", "connected"])));
        }
        // The nil UUID marks an operator CLI action, not an authenticated Supabase actor.
        await tx.insert(adminAudits).values({ eventId: event.id, actorId: "00000000-0000-0000-0000-000000000000", action: command === "grant" ? "admin_grant" : "admin_revoke" });
      });
      console.log(command === "grant" ? "Penugasan admin diperbarui. Tidak membuat akun atau menampilkan credential." : "Penugasan dicabut. Koneksi terkait dinonaktifkan; jalankan cleanup credential.");
    } finally { await connection.client.end({ timeout: 5 }); }
  } else throw new Error();
} catch {
  console.error("Operasi admin gagal. Periksa argumen, konfigurasi, hak akun database, dan secret manager. Tidak ada credential yang dicetak.");
  process.exitCode = 1;
}

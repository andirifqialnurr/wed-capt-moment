import "server-only";
import { eq } from "drizzle-orm";
import type { Database } from "./client";
import { events, capacities } from "./schema";

export async function seedDemoEvent(db: Database) {
  return db.transaction(async tx => {
    await tx.insert(events).values({ slug: "alya-raka", publicId: "ivory-garden", title: "Alya & Raka · Demo", opensAt: new Date("2027-06-19T00:00:00+07:00"), closesAt: new Date("2027-06-22T23:59:59+07:00"), uploadEnabled: false }).onConflictDoNothing();
    const [event] = await tx.select().from(events).where(eq(events.slug, "alya-raka"));
    if (!event || event.publicId !== "ivory-garden") throw new Error("Konfigurasi acara demo sudah dipakai oleh data lain.");
    await tx.insert(capacities).values({ eventId: event.id, maxBytes: 1024 ** 3 }).onConflictDoNothing();
    return { slug: event.slug, reservationsEnabled: event.uploadEnabled };
  });
}

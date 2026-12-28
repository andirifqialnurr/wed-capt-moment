import type { NextRequest } from "next/server";
import { session } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  return session(request, (await context.params).slug, true);
}

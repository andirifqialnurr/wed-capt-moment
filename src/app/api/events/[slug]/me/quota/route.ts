import type { NextRequest } from "next/server";
import { quota } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  return quota(request, (await context.params).slug);
}

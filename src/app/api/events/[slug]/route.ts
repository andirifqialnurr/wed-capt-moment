import type { NextRequest } from "next/server";
import { publicEvent } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  return publicEvent(request, (await context.params).slug);
}

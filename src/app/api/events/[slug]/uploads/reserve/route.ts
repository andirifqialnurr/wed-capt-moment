import type { NextRequest } from "next/server";
import { reserve } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  return reserve(request, (await context.params).slug);
}

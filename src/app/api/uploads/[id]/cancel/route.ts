import type { NextRequest } from "next/server";
import { upload } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return upload(request, (await context.params).id, true);
}

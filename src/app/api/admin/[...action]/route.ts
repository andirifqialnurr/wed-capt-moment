import type { NextRequest } from "next/server";
import { handleAdmin } from "@/server/admin/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(request: NextRequest, context: { params: Promise<{ action: string[] }> }) {
  return handleAdmin(request, (await context.params).action);
}
export async function POST(request: NextRequest, context: { params: Promise<{ action: string[] }> }) {
  return handleAdmin(request, (await context.params).action);
}

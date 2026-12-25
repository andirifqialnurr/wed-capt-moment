import { NextRequest, NextResponse } from "next/server";
import { event } from "@/lib/event";

export async function GET(request: NextRequest, { params }: { params: Promise<{ publicId: string; action: string }> }) {
  const { publicId, action } = await params;
  if (publicId !== event.publicId || !["moments", "twibbon"].includes(action)) {
    return new Response("QR acara tidak ditemukan.", { status: 404 });
  }
  return NextResponse.redirect(new URL(`${event.base}/${action}`, request.url), 307);
}

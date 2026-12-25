import QRCode from "qrcode";
import { type NextRequest } from "next/server";
import { qrTarget } from "@/lib/event";

export async function GET(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (action !== "moments" && action !== "twibbon") return new Response("QR tidak ditemukan.", { status: 404 });
  const target = qrTarget(action);
  const svg = request.nextUrl.searchParams.get("format") === "svg";
  const options = { errorCorrectionLevel: "M" as const, margin: 4, width: 1200, color: { dark: "#000000", light: "#ffffff" } };
  const filename = `ivory-garden-${action}.${svg ? "svg" : "png"}`;
  const headers = { "Content-Type": svg ? "image/svg+xml" : "image/png", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" };
  if (svg) return new Response(await QRCode.toString(target, { ...options, type: "svg" }), { headers });
  return new Response(new Uint8Array(await QRCode.toBuffer(target, options)), { headers });
}

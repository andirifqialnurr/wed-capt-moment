export const kitFormats = [
  { id: "poster", label: "Poster A4", detail: "210 × 297 mm · pintu masuk", width: "210mm", height: "297mm", page: "A4 portrait" },
  { id: "table", label: "Kartu meja A6", detail: "148 × 105 mm · meja tamu", width: "148mm", height: "105mm", page: "148mm 105mm" },
  { id: "screen", label: "Layar TV", detail: "16:9 · layar venue", width: "297mm", height: "167mm", page: "A4 landscape" },
] as const;

export type KitFormat = typeof kitFormats[number]["id"];
export type QrSelection = "both" | "moments" | "twibbon";

export function normalizeQrOrigin(value: string) {
  let url: URL;
  try { url = new URL(value.trim()); }
  catch { throw new Error("Masukkan alamat lengkap, misalnya http://192.168.1.10:3000 atau https://domain-anda.id."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || !url.hostname) {
    throw new Error("Gunakan alamat HTTP atau HTTPS tanpa username dan password.");
  }
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Masukkan alamat utama saja, tanpa path, query, atau tanda #.");
  }
  return url.origin;
}

export function qrOriginKind(origin: string): "loopback" | "http" | "https" {
  const url = new URL(origin);
  if (["localhost", "127.0.0.1", "0.0.0.0", "[::1]"].includes(url.hostname) || url.hostname.endsWith(".localhost")) return "loopback";
  return url.protocol === "https:" ? "https" : "http";
}

export function kitPrintStyle(format: KitFormat) {
  const paper = kitFormats.find(item => item.id === format)!;
  return `@media print {
    @page { size: ${paper.page}; margin: 0; }
    html:has(.kit-page), body:has(.kit-page) { margin: 0 !important; padding: 0 !important; background: white !important; }
    .kit-page .kit-chrome, .kit-page .no-print { display: none !important; }
    .kit-page .kit-main, .kit-page .kit-layout, .kit-page .kit-preview-column, .kit-page .kit-preview-stage {
      display: block !important; position: static !important; width: auto !important; max-width: none !important;
      min-height: 0 !important; height: auto !important; margin: 0 !important; padding: 0 !important; border: 0 !important;
      background: transparent !important; box-shadow: none !important;
    }
    .kit-page .kit-printable {
      width: ${paper.width} !important; height: ${paper.height} !important; max-width: none !important;
      margin: 0 !important; border: 0 !important; box-shadow: none !important; break-inside: avoid;
      print-color-adjust: exact; -webkit-print-color-adjust: exact;
    }
    .kit-page .kit-sheet-url { overflow-wrap: anywhere; }
  }`;
}

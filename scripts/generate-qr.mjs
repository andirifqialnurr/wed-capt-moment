import QRCode from "qrcode";
import { mkdir, writeFile } from "node:fs/promises";

const origin = new URL(process.argv[2] || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000");
if (!["http:", "https:"].includes(origin.protocol) || origin.username || origin.password) throw new Error("Gunakan origin HTTP(S) yang valid.");
const directory = "public/qr";
await mkdir(directory, { recursive: true });
const manifest = { origin: origin.origin, productionReady: origin.protocol === "https:" && !["localhost", "127.0.0.1"].includes(origin.hostname), codes: [] };
for (const action of ["moments", "twibbon"]) {
  const target = `${origin.origin}/q/ivory-garden/${action}`;
  const options = { errorCorrectionLevel: "M", margin: 4, width: 1200 };
  await QRCode.toFile(`${directory}/${action}.png`, target, options);
  await writeFile(`${directory}/${action}.svg`, await QRCode.toString(target, { ...options, type: "svg" }));
  manifest.codes.push({ action, target });
}
await writeFile(`${directory}/manifest.json`, JSON.stringify(manifest, null, 2) + "\n");
console.log(manifest.productionReady ? "QR generated. Test the deployed routes and physical prints before distribution." : "QR lokal dibuat. Jangan cetak untuk tamu sebelum mengganti origin dengan alamat yang bisa mereka akses.");
console.log(manifest.codes);

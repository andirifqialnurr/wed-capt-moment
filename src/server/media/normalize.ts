import "server-only";
import sharp from "sharp";
import { BackendError } from "../errors";
import { MAX_INPUT_BYTES } from "../contracts";

export const MAX_PIXELS = 40_000_000;
export const MAX_OUTPUT_BYTES = 3 * 1024 * 1024;
export const MAX_THUMBNAIL_BYTES = 1024 * 1024;
export type ImageMime = "image/jpeg" | "image/png" | "image/webp";
const reject = (code: string, message: string, status = 422) => new BackendError(status, code, message);

function format(bytes: Buffer): ImageMime | undefined {
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
}
function animatedPng(bytes: Buffer) {
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    if (length > bytes.length - offset - 12) return false;
    if (bytes.toString("ascii", offset + 4, offset + 8) === "acTL") return true;
    offset += length + 12;
  }
  return false;
}
export async function normalizeImage(input: Uint8Array, declaredMime: string) {
  if (!input.byteLength || input.byteLength > MAX_INPUT_BYTES) throw reject("IMAGE_SIZE", "Ukuran foto harus 1 byte sampai 10 MiB.", 413);
  const bytes = Buffer.from(input);
  const mime = format(bytes);
  if (!mime || mime !== declaredMime) throw reject("IMAGE_TYPE", "Isi foto tidak sesuai dengan JPEG, PNG, atau WebP yang dinyatakan.", 415);
  if (mime === "image/png" && animatedPng(bytes)) throw reject("IMAGE_ANIMATED", "Foto animasi tidak didukung. Pilih gambar statis.");
  const decoder = () => sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "warning", sequentialRead: true }).timeout({ seconds: 10 });
  try {
    const metadata = await decoder().metadata();
    const expected = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" }[mime];
    if (metadata.format !== expected || !metadata.width || !metadata.height || metadata.width * metadata.height > MAX_PIXELS) throw reject("IMAGE_DIMENSIONS", "Dimensi foto tidak valid atau melebihi 40 megapiksel.");
    if ((metadata.pages ?? 1) > 1 || metadata.delay?.length) throw reject("IMAGE_ANIMATED", "Foto animasi tidak didukung. Pilih gambar statis.");
    let photo: Buffer | undefined;
    for (const [side, quality] of [[2560, 85], [2560, 70], [2048, 60]] as const) {
      const result = await decoder().rotate().resize({ width: side, height: side, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality }).toBuffer({ resolveWithObject: true });
      if (result.data.byteLength <= MAX_OUTPUT_BYTES) { photo = result.data; break; }
    }
    if (!photo || !Buffer.isBuffer(photo)) throw reject("IMAGE_OUTPUT_SIZE", "Hasil foto masih terlalu besar setelah normalisasi.");
    const info = await sharp(photo).metadata();
    const thumbnail = await sharp(photo).resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 75 }).timeout({ seconds: 10 }).toBuffer();
    if (!info.width || !info.height || thumbnail.byteLength > MAX_THUMBNAIL_BYTES) throw reject("IMAGE_OUTPUT_SIZE", "Hasil thumbnail belum memenuhi batas ukuran.");
    return { photo, thumbnail, mimeType: "image/jpeg" as const, width: info.width, height: info.height, bytes: photo.byteLength, thumbnailBytes: thumbnail.byteLength };
  } catch (reason) {
    if (reason instanceof BackendError) throw reason;
    throw reject("IMAGE_INVALID", "Foto tidak dapat didekode dengan aman. Pilih file lain atau ekspor ulang sebagai gambar statis.");
  }
}

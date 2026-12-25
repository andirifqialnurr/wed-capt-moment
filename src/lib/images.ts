export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_PIXELS = 40_000_000;
const types = new Set(["image/jpeg", "image/png", "image/webp"]);

export function validateImageFile(file: Pick<File, "type" | "size">) {
  if (!types.has(file.type)) return "Gunakan foto JPG, PNG, atau WebP. HEIC perlu dikonversi terlebih dahulu.";
  if (file.size > MAX_FILE_BYTES) return "Ukuran foto maksimal 10 MiB.";
  if (file.size === 0) return "File foto kosong.";
  return null;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Foto tidak dapat dibaca. Pilih file gambar yang lain."));
    image.src = src;
  });
}

export async function readImage(file: File) {
  const error = validateImageFile(file);
  if (error) throw new Error(error);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10";
  const webp = new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP";
  if (!(jpeg || png || webp)) throw new Error("Isi file bukan foto JPG, PNG, atau WebP yang valid.");
  const text = new TextDecoder("latin1").decode(bytes);
  if ((png && text.includes("acTL")) || (webp && text.includes("ANIM"))) {
    throw new Error("Gunakan foto statis, bukan gambar animasi.");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    if (image.naturalWidth * image.naturalHeight > MAX_PIXELS) {
      throw new Error("Resolusi foto maksimal 40 megapiksel. Perkecil foto terlebih dahulu.");
    }
    return { image, url };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export function canvasBlob(canvas: HTMLCanvasElement, type = "image/png", quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Gambar gagal dibuat. Silakan coba lagi.")), type, quality);
  });
}

export async function preparePhoto(file: File) {
  const { image, url } = await readImage(file);
  try {
    const ratio = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * ratio);
    canvas.height = Math.round(image.naturalHeight * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Browser tidak mendukung pengolahan gambar.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { blob: await canvasBlob(canvas, "image/jpeg", .86), width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function cropRect(iw: number, ih: number, zoom: number, x: number, y: number, width = 1080, height = 1350) {
  const scale = Math.max(width / iw, height / ih) * zoom;
  const dw = iw * scale;
  const dh = ih * scale;
  return { x: (width - dw) * x / 100, y: (height - dh) * y / 100, width: dw, height: dh };
}

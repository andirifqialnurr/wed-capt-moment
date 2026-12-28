import { canvasBlob, cropRect } from "./images";

export function cameraConstraints(deviceId?: string): MediaStreamConstraints {
  return {
    audio: false,
    video: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: "user" } }),
      width: { ideal: 1920 },
      height: { ideal: 1440 },
    },
  };
}

export function stopCameraStream(stream: MediaStream | null) {
  stream?.getTracks().forEach(track => track.stop());
}

export function cameraErrorMessage(error: unknown) {
  const name = error && typeof error === "object" && "name" in error ? String(error.name) : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "Izin kamera belum diberikan. Izinkan kamera pada pengaturan situs browser, lalu coba lagi. Anda juga bisa memilih foto dari galeri.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
    return "Kamera yang diminta tidak tersedia. Coba kamera lain atau pilih foto dari galeri.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Kamera belum bisa digunakan. Tutup aplikasi lain yang memakai kamera, lalu coba lagi atau pilih foto dari galeri.";
  }
  return "Kamera belum bisa dibuka. Coba lagi, atau gunakan foto dari galeri.";
}

export async function captureCameraFrame(video: HTMLVideoElement, mirror: boolean) {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    throw new Error("Kamera belum siap mengambil foto. Tunggu pratinjau tampil, lalu coba lagi.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Browser ini belum mendukung pengambilan foto. Gunakan galeri.");
  const crop = cropRect(video.videoWidth, video.videoHeight, 1, 50, 50);
  if (mirror) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, crop.x, crop.y, crop.width, crop.height);
  const blob = await canvasBlob(canvas, "image/jpeg", .92);
  return new File([blob], `foto-kamera-${Date.now()}.jpg`, { type: "image/jpeg" });
}

export type AdminEvent = { id: string; slug: string; title: string; role: "owner" | "moderator"; driveConnected: boolean; connectedAt: string | null; mediaUploadAvailable: false };
export type AdminSession =
  | { stage: "login" }
  | { stage: "denied" }
  | { stage: "mfa"; factors: { id: string; verified: boolean }[] }
  | { stage: "ready"; events: AdminEvent[]; driveAvailable: boolean };
export type MfaEnrollment = { factorId: string; qr: string; manualKey: string };

export function driveResultMessage(code: string) {
  const messages: Record<string, string> = {
    DRIVE_SECRET_FAILED: "Credential baru belum dapat dikonfirmasi. Operator perlu memeriksa Secret Manager, identitas layanan, dan izin IAM. Kode hasil: DRIVE_SECRET_FAILED.",
    MFA_REQUIRED: "Verifikasi autentikator diperlukan. Setelah verifikasi, mulai ulang koneksi Drive.",
    ADMIN_SESSION_REQUIRED: "Sesi pengelola perlu diperbarui. Masuk kembali, verifikasi autentikator, lalu mulai koneksi baru.",
    DRIVE_FLOW_EXPIRED: "Alur koneksi sudah dipakai, diganti, atau kedaluwarsa. Mulai koneksi baru pada profil browser yang sama.",
    DRIVE_CONSENT_DECLINED: "Persetujuan Google dibatalkan. Status koneksi yang sudah tersimpan tetap ditampilkan di bawah.",
    DRIVE_REFRESH_MISSING: "Izin offline belum dikonfirmasi. Ulangi koneksi dan persetujuan Google. Kode hasil: DRIVE_REFRESH_MISSING.",
  };
  return Object.hasOwn(messages, code) ? messages[code] : "Koneksi baru belum selesai. Periksa status yang tersimpan di bawah, lalu ulangi koneksi setelah verifikasi bila diperlukan.";
}

import { driveCheckConfig, DriveCheckError, GoogleDriveCheck, safeDriveError } from "./lib/google-drive-check";
import { startLocalDriveCheck } from "./lib/local-drive-check";

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help")) {
    console.log("bun run drive:check              Uji OAuth + Drive dengan persetujuan browser.\nbun run drive:check --preflight  Periksa konfigurasi dan halaman awal Google saja.\nToken tidak disimpan. Tidak membuat/mengubah file, folder, atau sharing.");
    return;
  }
  if (args.some(arg => arg !== "--preflight")) throw new DriveCheckError("ARGUMENT_INVALID", "Opsi tidak dikenali. Gunakan bun run drive:check --help.");
  const config = driveCheckConfig();
  const provider = new GoogleDriveCheck(config);
  if (args.includes("--preflight")) {
    try {
      const prepared = await provider.authorize(crypto.randomUUID());
      const response = await fetch(prepared.url, { redirect: "manual", signal: AbortSignal.timeout(15000) });
      const location = response.headers.get("location");
      const next = location ? new URL(location) : undefined;
      const reachedLogin = response.status >= 300 && response.status < 400 && next?.hostname === "accounts.google.com" && /ServiceLogin|signin|AccountChooser/i.test(next.pathname);
      console.log(reachedLogin
        ? "Konfigurasi lokal terbaca dan permintaan awal mencapai login Google.\nClient Secret dan akses Drive belum diuji.\nJalankan bun run drive:check untuk memberi persetujuan OAuth."
        : "Google belum mengarahkan permintaan awal ke login.\nPeriksa OAuth Client web dan Authorized redirect URI.\nKredensial dan respons mentah tidak ditampilkan.");
      if (!reachedLogin) process.exitCode = 1;
    } finally { provider.dispose(); }
    return;
  }
  const tool = await startLocalDriveCheck(config, provider);
  const interrupt = () => { process.exitCode = 130; void tool.close(); };
  const terminate = () => { process.exitCode = 143; void tool.close(); };
  process.once("SIGINT", interrupt);
  process.once("SIGTERM", terminate);
  console.log(`Alat uji Google Drive lokal siap.\n\nBuka tautan sekali pakai ini pada komputer yang sama:\n${tool.startUrl}\n\nLogin langsung di Google dengan akun Test user.\nPeriksa nama aplikasi dan izin drive.file sebelum menyetujui.\nBatas tunggu 10 menit. Ctrl+C untuk membatalkan.\n\nHanya membaca informasi kuota Drive.\nTidak membuat file/folder atau mengubah sharing.\nToken tidak disimpan. Integrasi produksi belum aktif.`);
  try {
    const result = await tool.finished;
    console.log(`\n${result.message}\nKode: ${result.code}\nAlat uji sudah berhenti.`);
    if (!result.ok && !process.exitCode) process.exitCode = 1;
  } finally {
    process.removeListener("SIGINT", interrupt);
    process.removeListener("SIGTERM", terminate);
    await tool.close();
  }
}

try { await main(); }
catch (reason) {
  const error = safeDriveError(reason);
  console.error(`${error.message}\nKode: ${error.code}\nKredensial, token, dan kode OAuth tidak ditampilkan.`);
  process.exitCode = 1;
}

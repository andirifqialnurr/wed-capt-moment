# Lingkungan lokal dengan Docker

Stack lokal memakai Supabase CLI 3.8.0: PostgreSQL 17, Supabase Auth/GoTrue, gateway, REST, dan Storage. Bukan provider fixture. Data berada di volume Docker proyek `wed-cap-moment-local` dan dipertahankan saat stop. Tidak memakai akun Supabase cloud atau Google Secret Manager.

## Jalankan

```bash
bun install --frozen-lockfile
bun run local:up
bun run build
bun run local:app
```

Buka **http://127.0.0.1:3020/admin**. Jangan mengganti hostname menjadi localhost di tengah login/OAuth karena cookie/origin harus konsisten.

Akun pengelola development dibuat dengan email lokal dan password acak unik, bukan password default di source. Buka `.local/credentials.json` sendiri melalui editor untuk memasukkan email/password pada formulir. Jangan menyalin isinya ke chat, screenshot, Git atau log. Siapkan aplikasi autentikator melalui panel. Akun tersebut hanya untuk development, bukan akun Google. Password tidak dicetak oleh skrip.

- API/Auth: `127.0.0.1:54341`.
- PostgreSQL: `127.0.0.1:54342`.
- Akun database aplikasi `wcm_local` terpisah dari akun migrasi; runtime diverifikasi non-owner/non-privileged.
- Schema privat `wcm` tidak diekspos REST. Dua bucket `wcm-staging` dan `wcm-media` dibuat private, dengan limit 10 MiB dan MIME JPEG/PNG/WebP.
- `.env` Google yang sudah ada tidak diubah atau disalin. Konfigurasi khusus disimpan di `.local/runtime.json` berizin 0600. Runner mematikan konfigurasi Google pada proses aplikasi lokal; tidak membuat folder, file, grant, atau secret cloud.
- Event demo disiapkan dengan penerimaan upload tetap ditutup. Tidak diam-diam mengaktifkan upload tamu.

CLI Supabase Docker awalnya menerbitkan port pada semua interface. Skrip mengikat ulang database/gateway ke IPv4 loopback dan mempertahankan volume serta konfigurasi gateway sebelum bootstrap akun aplikasi. Ada jeda saat CLI melakukan startup sebelum pembatasan ini diterapkan: gunakan jaringan tepercaya, jangan gunakan data/credential produksi, dan jangan menganggap stack ini konfigurasi hosting publik. Skrip hanya mendukung Docker context Unix lokal, bukan daemon remote. Tidak memakai mode stack native eksperimental.

`local:up` dapat dijalankan ulang dan mempertahankan akun/password/database/bucket; layanan milik proyek dapat direstart untuk memulihkan koneksi setelah rebinding. Jangan menjalankannya saat proses pengujian/aplikasi sedang melayani request penting. Container proyek lain tidak dihentikan.

## Verifikasi nyata lokal

Saat port 3020 belum dipakai:

```bash
bun run local:verify
```

Perintah membuat akun uji sementara, menjalankan production Next.js, lalu menguji login HTTP, penyiapan/verifikasi MFA/TOTP melalui GoTrue asli menggunakan library OTPAuth, pembacaan akses acara, dan logout. Gambar PNG sintetis 2 × 2 dikirim ke bucket privat, diunduh kembali dan dibandingkan byte-nya; permintaan anonim ditolak. Akun uji, membership, object uji dan proses web dibersihkan setelah tes. Tidak mencetak password, OTP, QR/key, session cookie atau service-role key.

Hasil saat implementasi: PASS. Ini bukti Auth/MFA dan storage infrastruktur lokal, **bukan** bukti pipeline upload tamu, normalisasi server, kuota binary, moderasi atau sinkronisasi Drive. UI foto/twibbon masih menyimpan ke demo browser. Pipeline media tersebut tetap tahap berikutnya.

## Berhenti

Hentikan `local:app` dengan Ctrl+C terlebih dahulu, lalu:

```bash
bun run local:stop
```

Volume tidak dihapus. Jangan menjalankan `supabase db reset`, `stop --no-backup`, `docker volume prune` atau menghapus `.local` jika ingin mempertahankan data/configuration. Simpan cadangan privat sebelum operasi destruktif. Folder `.local`, cache CLI dan log/artifact masuk gitignore; file config Supabase dan skrip saja yang dilacak. Status CLI berisi rahasia: jangan menjalankan atau membagikan output `supabase status` tanpa redaksi.

Scoped gate PASS: konfigurasi/status tidak diklaim sebagai upload tamu, provider nyata lokal diverifikasi melalui request, bucket anonim ditolak, credential tidak dicetak, build/typecheck/lint dijalankan. Tidak ada perubahan UI, aset, musik, atau alur penyimpanan foto demo.

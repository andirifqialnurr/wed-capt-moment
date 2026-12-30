# Admin, MFA, dan credential Drive

## Status C2

Kode panel `/admin`, login pengelola melalui Supabase Auth, penyiapan/verifikasi TOTP, penugasan acara, OAuth Drive offline, penyimpanan credential melalui Google Secret Manager, pemutusan koneksi, dan rekonsiliasi credential sudah tersedia.

**Belum diaktifkan pada akun produksi.** Database persisten, Supabase Auth nyata, IAM/ADC Secret Manager, akun pengelola, serta domain HTTPS masih perlu dikonfigurasi oleh pemilik. Pengujian memakai PostgreSQL asli sementara dan provider fixture. Keberhasilan uji lokal `DRIVE_CHECK_OK` sebelumnya dikonfirmasi pemilik, tetapi alat tersebut tidak menyimpan token dan tidak otomatis mengonfigurasi panel ini.

Belum ada transfer binary, private staging, normalisasi server, moderasi, target folder album, worker publikasi, atau galeri bersama. Tombol Simpan ke demo tetap menyimpan di IndexedDB. API tamu tetap mengembalikan `mediaUploadAvailable: false` dan `driveConnected: false` sampai pipeline album tersedia. Status admin **Izin Drive tersimpan** hanya berarti credential koneksi telah diverifikasi saat OAuth dan disimpan, bukan berarti foto sudah masuk Drive atau token dijamin terus valid.

## Konfigurasi untuk mencoba akun nyata

### Database dan Supabase Auth

1. Siapkan PostgreSQL persisten, akun migrasi, dan akun runtime non-owner sesuai [fondasi backend](BACKEND-FOUNDATION.md). Supabase dapat menyediakan PostgreSQL dan Auth; web tidak harus di VPS.
2. Isi konfigurasi di `.env` **atau** `.env.local`. Jangan menimpa credential yang sudah ada. `.env.local` mendapat prioritas atas `.env`; nilai kosong di sana dapat menutupi nilai `.env`.
3. Gunakan nama berikut, tanpa menambah awalan NEXT_PUBLIC:

   ```env
   DATABASE_URL=
   DATABASE_MIGRATION_URL=
   APP_ORIGIN=http://localhost:3000
   BACKEND_ENV=local
   SUPABASE_URL=
   SUPABASE_PUBLISHABLE_KEY=
   GOOGLE_CLIENT_ID=
   GOOGLE_CLIENT_SECRET=
   GOOGLE_REDIRECT_URI=http://localhost:3000/api/admin/drive/callback
   GOOGLE_SECRET_MANAGER_PROJECT_ID=
   ```

   Isi credential langsung melalui editor atau fasilitas secret penyedia. Jangan mengirim nilainya melalui chat. Gunakan publishable key baru berawalan `sb_publishable_`, bukan secret/service-role key atau anon JWT legacy. Auth memakai URL project Supabase kanonis, tanpa path. HTTP provider hanya diizinkan pada loopback dalam mode local; provider remote wajib HTTPS.

4. Jalankan:

   ```bash
   bun run db:migrate
   bun run db:seed
   ```

   Seed membuat acara demo `alya-raka` dengan upload ditutup. Tidak mengubah acara menjadi undangan nyata atau menerima foto.

5. Di dashboard Supabase, buat akun pengelola dengan metode email/password yang didukung provider dan aktifkan TOTP MFA. Atur kata sandi sendiri melalui kanal provider. Jangan memakai atau mengirim password Google ke chat. Nonaktifkan pendaftaran publik jika tidak diperlukan. Tidak ada formulir signup atau reset password publik pada panel ini.
6. Ambil UUID akun yang benar dari dashboard, lalu jalankan operator CLI:

   ```bash
   bun run admin:grant --event alya-raka --user-id <UUID-akun-Supabase> --role owner
   ```

   Ganti placeholder UUID, jangan mengetik tanda `< >`. CLI membutuhkan `DATABASE_MIGRATION_URL`, tidak mencetak credential, dan tidak membuat akun Auth. Cocokkan UUID dengan akun non-anonim di provider. Role `moderator` dapat membaca status acara tetapi tidak mengganti koneksi Drive. Metadata pengguna atau email yang dikirim browser tidak memberi role.

7. Restart aplikasi setelah mengubah konfigurasi env. Jalankan `bun run dev`, lalu buka `/admin`. Masuk dengan akun aplikasi dan siapkan/pakai aplikasi autentikator. QR/key hanya untuk aplikasi autentikator milik Anda, bukan untuk dibagikan ke chat. Gunakan satu tab saat penyiapan MFA. Untuk pemulihan password/MFA yang hilang, gunakan prosedur operator pada penyedia Auth; tidak ada bypass MFA di aplikasi.

Produksi memakai `BACKEND_ENV=production`, `APP_ORIGIN=https://...`, PostgreSQL dengan `sslmode=verify-full`, dan callback Google yang persis sama origin/path-nya. Akun runtime privileged ditolak. Jangan mematikan verifikasi TLS agar koneksi berhasil.

### Google Secret Manager dan OAuth

1. Aktifkan **Secret Manager API** pada project yang dipilih dan isi project **ID**, bukan nomor project, pada `GOOGLE_SECRET_MANAGER_PROJECT_ID`. Tinjau tarif/kuota Google; aplikasi tidak membuat akun, mengaktifkan billing, atau mengaktifkan API secara otomatis.
2. Siapkan Application Default Credentials melalui fasilitas resmi Google. Untuk server produksi, gunakan service identity/Workload Identity Federation sesuai hosting. Untuk development, operator yang memahami izin dapat memakai alur ADC resmi Google Cloud CLI melalui browser. Jangan mengirim token, file ADC, atau private key ke chat; jangan menaruhnya di repositori. Kode tidak menggunakan service account sebagai pemilik My Drive.
3. Identitas runtime secret store membutuhkan izin minimum `secretmanager.secrets.create`, `secretmanager.versions.add`, dan `secretmanager.secrets.delete` pada project khusus aplikasi yang sesuai. Gunakan custom IAM role/condition yang direview, bukan memberi project Owner. Tahap C2 tidak membaca secret payload kembali; izin pembacaan worker baru dibutuhkan pada tahap publikasi. Jangan memberikan izin Secret Manager kepada browser/tamu.
4. Tetap gunakan OAuth Client web dan scope `drive.file`. Daftarkan `GOOGLE_REDIRECT_URI` yang persis cocok dengan `APP_ORIGIN` dan `/api/admin/drive/callback`. Akun pemilik Drive tetap perlu menjadi Test user jika project Google masih Testing. Periksa masa berlaku refresh token dan persyaratan publikasi OAuth sebelum acara; izin offline bukan jaminan token tidak kedaluwarsa atau dicabut.
5. Setelah login dan MFA pada `/admin`, klik **Hubungkan Google Drive**. Google meminta memilih akun secara eksplisit, kemudian persetujuan offline. Tetap gunakan browser/profil yang memulai alur. Jangan menyalin callback ke profil lain.
6. Callback memeriksa sesi, MFA, keanggotaan owner, state, dan PKCE; lalu menukar kode melalui SDK Google, memeriksa audience/scope/expiry, dan membaca metadata kuota. **Tidak ada operasi file/folder/sharing Drive.**
7. Refresh credential ditulis ke secret `wcm-drive-<UUID>` melalui SDK resmi. Hanya setelah versi secret dikonfirmasi dan transaksi database berhasil, koneksi ditandai tersimpan. Database menyimpan nama/version resource, bukan token. Respons Google yang memakai nomor project kanonis dinormalisasi ke alias project ID terkonfigurasi tanpa menerima referensi bebas dari browser. Access token tidak dipersistenkan. Jika Secret Manager gagal, koneksi baru tidak diaktifkan; credential tidak dialihkan ke `.env`, file plaintext, atau memory fallback.

Client Secret tetap konfigurasi server, tidak masuk browser. Google token hanya berada sementara di memori proses dan payload Secret Manager. String JavaScript tidak menjamin penghapusan fisik memori. Supabase session token berbeda dari Google token: SDK Supabase menyimpan sesi admin melalui cookie HttpOnly server, bukan localStorage. Cookie admin maksimal 30 hari, Secure/`__Host-` di HTTPS; verifier OAuth cookie berumur sepuluh menit. Cookie tidak memberi otorisasi tanpa validasi provider dan membership.

## Putus koneksi dan cleanup

**Putuskan koneksi aplikasi** menonaktifkan koneksi dan alur pending di database terlebih dahulu. Tidak menghapus foto/folder/permission dan tidak melakukan Google revoke otomatis, karena revoke dapat memengaruhi grant lain pada client yang sama.

Penghapusan credential dilakukan operator/scheduler melalui:

```bash
bun run admin:cleanup
```

Jadwalkan perintah ini dengan scheduler tepercaya pada deployment; aplikasi belum memasang cron cloud otomatis. CLI memakai akun runtime backend dan identitas Secret Manager, tidak memerlukan login browser atau koneksi Auth aktif. Konfigurasi project/OAuth untuk fasilitas Drive masih perlu tersedia. Kandidat pensiun mendapat jeda tiga menit dan diproses paling banyak 25 per eksekusi. Referensi nonaktif diperiksa ulang, termasuk delete yang sebelumnya 404, untuk merekonsiliasi write cloud yang terlambat setelah kegagalan proses. Koneksi aktif tidak dihapus. Error hanya menghasilkan jumlah gagal, bukan credential atau respons mentah provider.

Pencabutan membership:

```bash
bun run admin:revoke --event alya-raka --user-id <UUID-akun-Supabase>
bun run admin:cleanup
```

Pencabutan/downgrade lewat CLI menonaktifkan koneksi milik akun tersebut dalam transaksi yang sama. Gunakan CLI ini sebelum menghapus akun Auth atau mengubah penugasan secara manual. Men-delete akun di provider saja tidak otomatis menjalankan operasi database aplikasi. Jangan menghapus baris koneksi/event untuk menghilangkan jejak credential; foreign key mempertahankan referensi cloud dan event tidak dapat dihapus selama referensi ada. Retensi serta penghapusan tombstone/audit perlu runbook tersendiri sebelum publikasi.

Audit mencatat UUID aktor, acara, tindakan, dan waktu, tanpa kode/token/request body. Runtime hanya dapat membaca membership serta append audit, tidak memberi dirinya sendiri owner atau mengedit audit lama. Tindakan CLI memakai nil UUID sebagai penanda operator sistem, bukan klaim identitas manusia yang telah diautentikasi; identitas operator dan target perintah harus diaudit melalui akses database/CI yang digunakan. Ini bukan klaim non-repudiation atau audit independen.

## Batas implementasi

- Shell `/admin` tidak memuat data privat melalui RSC. Semua data/aksi memakai route handler dengan validasi di server; menyembunyikan tombol bukan boundary otorisasi. Tidak memerlukan Proxy untuk refresh RSC karena sesi hanya dibaca/ditulis di API yang meneruskan semua perubahan cookie SDK.
- Identitas diverifikasi melalui `getUser()` dan `getClaims()` SDK pada token yang sama, dengan pemeriksaan issuer/audience/session ID, bukan role dari cookie/body/user_metadata. TOTP verified dan AAL2 wajib untuk Drive.
- State dan verifier hanya disimpan sebagai digest di PostgreSQL. Verifier asli berada dalam cookie HttpOnly; state juga terikat ke user/session/acara dan diklaim atomik satu kali. Alur baru menggantikan alur pending lama. Expiry claim sepuluh menit, deadline aktivasi dua menit setelah claim.
- Origin persis dan batas JSON 8 KiB berlaku pada mutasi. Login dibatasi 10 per menit per digest email dan 300 per menit global; MFA 10 per menit per akun, aksi koneksi 12 per menit per akun. Batas ini bukan hasil load test. Edge protection dan konfigurasi rate limit provider tetap diperlukan sebelum rilis.
- Reconnect yang gagal tidak sengaja memutus koneksi tersimpan lama. Respons commit database yang hilang tidak langsung menghapus secret yang mungkin sudah aktif. Cleanup merekonsiliasi referensi yang terbukti nonaktif.
- Navigasi browser memakai Web Locks bila tersedia untuk menyerialkan request sesi admin. Refresh bersamaan lintas tab/perangkat atau respons refresh yang hilang masih dapat mengharuskan login ulang, mengikuti perilaku Supabase SSR. Tidak menjanjikan sesi tidak pernah terputus.
- Tidak ada endpoint admin untuk membaca token. Tidak ada admin bypass, akun/password default, atau mode provider palsu di aplikasi. Dependency injection fixture hanya dipanggil oleh tes; route runtime selalu menggunakan konfigurasi server dan provider resmi.
- Next development logging mengabaikan route admin dan menonaktifkan logging argumen Server Functions. Reverse proxy, CDN, APM, log jaringan/debug SDK harus dikonfigurasi operator untuk tidak merekam query callback, Cookie/Authorization, login body, OTP, QR/key atau payload secret. Jangan merekam alur akun nyata dengan Playwright trace/DevTools.
- Supabase/Google/KMS/IAM nyata, TLS remote, backup/restore, retensi, screen reader, keyboard virtual, dan HP fisik belum diverifikasi. Pemilihan kebijakan album, persetujuan privasi, serta hak aset tetap belum selesai.

## File dan bukti

| Bagian | File |
| --- | --- |
| UI dan state | `src/app/admin/`, `src/components/admin-console.tsx`, `src/lib/admin.ts` |
| Auth/cookie/config | `src/server/admin/auth.ts`, `config.ts` |
| Membership dan state transaksional | `src/server/admin/store.ts` |
| OAuth/Secret Manager | `src/server/admin/google.ts`, `secrets.ts`, `drive.ts` |
| Boundary API | `src/server/admin/http.ts`, `src/app/api/admin/[...action]/route.ts` |
| Migrasi | `db/migrations/0002_admin_drive.sql` menambah empat tabel privat, total dua belas RLS paksa |
| Operator | `scripts/admin.ts` |

```bash
bun run typecheck
bun run lint
bun run test:admin
bun run test:backend
bun run test:admin:browser
bun audit
```

30 tes unit provider/config, 28 tes integrasi admin (bagian dari total 74 tes backend), dan 39 tes UI admin menggunakan fixture. PostgreSQL dan proses HTTP Next.js asli dipakai dalam integrasi. Supabase protocol fixture menandatangani JWT uji melalui library JOSE dan meniru endpoint Auth; kode OTP fixture bukan bukti algoritme TOTP atau perangkat nyata. Google OAuth/Secret Manager di-mock melalui adapter/SDK, bukan akses akun cloud. Native HTTP memeriksa login/MFA/cookie/Origin; callback sukses diuji melalui handler dengan injection provider, bukan mengklaim token Google nyata tersimpan.

Lihat [delivery gate dan click-through](ADMIN-DRIVE-GATE.md). Jangan menyamakan hasil fixture dengan koneksi produksi yang sudah aktif.

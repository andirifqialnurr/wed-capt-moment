# Menguji koneksi Google Drive secara lokal

## Cara menjalankan

1. Pastikan `.env` atau `.env.local` berisi `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, dan `GOOGLE_REDIRECT_URI`. Jangan membagikan nilainya atau memasukkan file tersebut ke Git.
2. Untuk konfigurasi lokal yang sudah disiapkan, Authorized redirect URI di Google Cloud harus persis:

   ```text
   http://localhost:3000/api/admin/drive/callback
   ```

3. Jangan menjalankan dev server pada port callback yang sama. Alat tidak akan menghentikan server lain atau mengganti port terdaftar secara otomatis.
4. Jalankan dari folder proyek:

   ```bash
   bun install --frozen-lockfile
   bun run drive:check
   ```

5. Biarkan terminal berjalan. Buka **tautan sekali pakai yang tercetak di terminal**, pada browser komputer yang sama.
6. Login langsung di halaman Google menggunakan akun pemilik Drive yang terdaftar sebagai **Test user**. Periksa nama aplikasi dan izin yang diminta sebelum menyetujui. Jangan berikan password Google kepada aplikasi atau chat.
7. Setelah persetujuan, Google mengembalikan browser ke callback lokal. Halaman hasil dan terminal menampilkan kode hasil, lalu alat berhenti.

Jika berhasil, hasilnya **`DRIVE_CHECK_OK`**. Ini berarti pertukaran kode OAuth, audience token, scope `drive.file`, dan pembacaan metadata kuota melalui Drive API berhasil. Tidak berarti album produksi, upload foto, atau koneksi permanen sudah aktif.

Tautan berlaku satu kali. Batas menunggu sepuluh menit. Tekan Ctrl+C untuk membatalkan. Setelah alat berhenti, port callback dilepas dan dev server dapat dijalankan kembali.

## Apa yang dilakukan

- Menggunakan library resmi `google-auth-library`.
- Meminta hanya scope `https://www.googleapis.com/auth/drive.file`, dengan PKCE S256 dari library Google, state acak, dan cookie binding browser HttpOnly/SameSite=Lax.
- Menukar kode OAuth melalui SDK setelah state dan cookie cocok; callback yang diulang tidak menukar kode lagi.
- Memeriksa audience, expiry, serta scope token melalui Google.
- Memanggil **GET** `https://www.googleapis.com/drive/v3/about` dengan fields `storageQuota(limit,usage)`.
- Tidak meminta daftar/nama file, isi foto, atau scope profil/email, dan tidak menampilkan identitas akun. Nilai kuota tidak ditampilkan; keberhasilan pembacaan saja yang dilaporkan.
- Tidak membuat, mengunggah, mengubah, atau menghapus file/folder/permission.

Izin `drive.file` mencakup pengelolaan file aplikasi untuk integrasi berikutnya. Alat ini hanya menggunakan operasi baca metadata. Jika nama aplikasi/izin tidak sesuai dengan yang Anda siapkan, batalkan di Google.

## Batas penyimpanan dan keamanan

Alat meminta `access_type=online`, bukan offline. Access token hanya dipakai sementara dalam proses. Tidak menulis token/kode OAuth ke `.env`, database, berkas hasil, log, atau halaman hasil. Referensi credential SDK dilepas setelah pemeriksaan. Tidak ada jaminan penghapusan fisik string dari memori JavaScript; proses ditutup setelah selesai.

Cookie lokal hanya nonce pengikat browser selama pengujian, bukan token Google. Callback dibersihkan melalui redirect ke URL hasil tanpa code/state. Jangan membagikan URL callback mentah atau tangkapan Network/DevTools yang mungkin berisi kode/token.

Persetujuan aplikasi pada akun Google dapat tetap tercatat setelah alat berhenti. Token yang sudah diterbitkan Google mengikuti masa berlakunya di Google. Alat tidak melakukan revoke otomatis, karena itu dapat memutus grant/koneksi lain untuk client yang sama. Jika diinginkan, cabut akses aplikasi melalui pengaturan akun Google sendiri.

Server hanya bind ke `127.0.0.1`, memeriksa Host, dan hanya menerima callback HTTP localhost/127.0.0.1 dengan port 1024–65535. Tidak membuka CORS. Respons no-store/nosniff dengan referrer policy no-referrer. Callback diikat ke state, cookie, dan verifier yang disimpan sementara. Kode tidak dicetak, error SDK disanitasi, serta request dibatasi timeout tanpa retry pertukaran authorization code.

Alat ini **terpisah dari endpoint admin Next.js**. Saat perintah alat berjalan, path callback dilayani listener alat, bukan aplikasi. C2 kini juga menyediakan callback aplikasi pada path yang sama dengan pemeriksaan sesi admin/MFA/membership; jangan menjalankan keduanya pada port yang sama. Tidak ada callback aplikasi yang sengaja membuka koneksi tanpa autentikasi. Database, akun admin/MFA, secret manager, dan VPS tidak diperlukan untuk tes lokal ini.

## Pemeriksaan awal tanpa login

```bash
bun run drive:check --preflight
```

Mode ini memeriksa konfigurasi dan permintaan awal ke halaman login Google. Tidak mengirim Client Secret atau memperoleh token. Respons menuju login **belum membuktikan** Client Secret, test user, redirect registration setelah login, atau akses Drive sudah benar.

Preflight konfigurasi lokal saat implementasi berhasil menuju login Google. Pemilik kemudian menjalankan alur interaktif dan mengonfirmasi `DRIVE_CHECK_OK`: persetujuan dan pembacaan Drive berhasil, tanpa perubahan file/sharing. Hasil tersebut tidak menyimpan credential atau mengaktifkan koneksi permanen.

## Jika belum berhasil

| Hasil/kondisi | Langkah berikutnya |
| --- | --- |
| `CONFIG_CLIENT_ID` / `CONFIG_CLIENT_SECRET` | Periksa nama variabel dan pasangan OAuth Client web pada project yang benar. Jangan kirim nilainya di chat. |
| `CONFIG_CALLBACK` | Pakai URL HTTP localhost/127.0.0.1, port di atas 1023, path callback yang sama, tanpa query/hash. Alat ini menolak callback domain publik. |
| `CALLBACK_PORT_UNAVAILABLE` | Periksa terminal dev server yang memakai port tersebut. Hentikan sendiri bila aman; jangan menghentikan proses yang tidak dikenal. Alternatif port memerlukan perubahan URI pada Google Cloud dan env sekaligus. |
| Halaman Google menampilkan `redirect_uri_mismatch` | Cocokkan Authorized redirect URI persis, termasuk hostname, port, skema dan path. Jangan membuka callback langsung. |
| Google menolak akun penguji | Tambahkan email akun pemilik Drive ke Audience/Test users pada project OAuth yang sama. Jangan menambah semua tamu. |
| `CONSENT_DECLINED` | Persetujuan dibatalkan; tidak ada uji Drive. Jalankan ulang jika ingin menyetujui. |
| State/cookie tidak cocok | Gunakan browser yang memulai alur; jangan menyalin callback ke browser lain. Mulai ulang alat, bukan mematikan keamanan browser. |
| `OAUTH_CLIENT_REJECTED` | Google menolak pasangan Client ID/Secret pada pertukaran kode. Periksa kredensial project tersebut. |
| `OAUTH_CODE_REJECTED` | Kode tidak dapat dipakai. Ulangi alur baru, jangan memakai ulang URL callback lama. |
| `DRIVE_SCOPE_MISSING` | Izin drive.file belum diberikan. Periksa Data Access dan persetujuan Google. |
| `DRIVE_API_DISABLED` / `DRIVE_CHECK_FAILED` | Periksa aktivasi Drive API pada project client, izin, dan koneksi internet. |
| `CHECK_EXPIRED` | Batas waktu habis; jalankan ulang perintah. |

Halaman hasil tidak menampilkan credential atau kode OAuth. Jika perlu bantuan, sampaikan **kode hasil yang aman** seperti `DRIVE_API_DISABLED`, bukan token, secret, atau URL callback dengan query.

## File dan pengujian

- `scripts/check-google-drive.ts`: CLI, preflight, dan shutdown.
- `scripts/lib/google-drive-check.ts`: konfigurasi, SDK Google, pemeriksaan scope/audience dan quota metadata.
- `scripts/lib/local-drive-check.ts`: listener loopback, state/cookie binding, single-use callback dan receipt.
- `tests/drive/`: **42 tes** konfigurasi, protokol HTTP, SDK dengan transport Google yang dimock, error, timeout, cancel, serta pembersihan credential.
- `tests/drive-browser/`: **3 tes** Chromium/Firefox/WebKit dengan halaman Google fixture yang dimock. Memeriksa cookie pada navigasi kembali, callback, dan URL hasil bersih; bukan login Google nyata.

```bash
bun run typecheck
bun run lint
bun run test:drive
bunx --bun playwright install chromium firefox webkit
bun run test:drive:browser
bun audit
```

Tes otomatis menggunakan credential/code/token fixture, tidak mengirim credential `.env` ke Google dan tidak merekam alur OAuth nyata. Preflight live adalah pemeriksaan terpisah yang hanya mengirim Client ID, scope, callback, state dan challenge publik.

Scoped gate alat: PASS untuk perilaku yang diuji. Perintah dan hasil bukan placeholder, pesan tidak mengklaim Drive terhubung sebelum RPC sukses, error tidak mencetak rahasia, serta state sukses/ditolak/gagal/timeout/cancel diuji. Komentar hanya menjelaskan constraint single-use code dan batas redirect Playwright. Tidak ada perubahan UI, aset, musik, atau desain undangan.

## Setelah uji lokal berhasil

Kode login/MFA admin, callback aplikasi terotorisasi, offline access dan penyimpanan credential melalui Secret Manager kini tersedia di [C2](ADMIN-DRIVE.md), tetapi layanan nyata masih memerlukan konfigurasi. Private staging, moderasi, worker dan publikasi file Drive belum tersedia. Uji lokal ini tidak menyimpan refresh token atau mengubah status `driveConnected` pada API fondasi.

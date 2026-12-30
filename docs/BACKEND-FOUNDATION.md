# Fondasi backend: sesi anonim dan kuota server

## Status tahap C1

Sudah diimplementasikan: schema PostgreSQL melalui Drizzle, migrasi, sesi anonim HttpOnly, kuota server gabungan tujuh foto/twibbon, reservasi metadata idempoten, pembatalan, expiry/cleanup, batas kapasitas acara, dan pembatasan permintaan berbasis database.

**Belum diimplementasikan:** transfer binary, signed upload Storage, decoder/normalisasi server, worker, moderasi, publikasi Google Drive, galeri lintas browser, dan deployment publik. Kode login/MFA admin serta credential Drive ditambahkan di [C2](ADMIN-DRIVE.md), tetapi layanan akun nyata belum dikonfigurasi. UI yang ada sengaja masih memakai IndexedDB dan label demo. Mengisi konfigurasi database tidak diam-diam mengubah tombol Simpan ke demo menjadi upload server.

API reservasi menghasilkan record metadata, bukan bukti file diterima. Respons menyatakan `mediaUploadAvailable: false` dan `driveConnected: false`. Tidak ada endpoint finalize/commit publik. Fungsi `commitValidatedUpload` hanya merupakan transisi internal untuk worker tepercaya pada tahap berikutnya; caller wajib sudah memeriksa file dan menyimpan hasil privat. Pengujian transisi tersebut memakai metadata fixture, bukan mengklaim foto telah dinormalisasi atau disimpan di Drive.

## Struktur dan model

- `src/server/db/schema.ts`: delapan tabel awal C1 dalam schema privat `wcm`; C2 menambah empat tabel admin/Drive, total dua belas dengan RLS paksa.
- `db/migrations/0000_foundation.sql`: tabel, constraint, indeks, RLS.
- `db/migrations/0001_backend_access.sql`: RLS paksa dan policy khusus role backend.
- `src/server/foundation.ts`: sesi, reservasi, ledger, dan transisi internal.
- `src/server/http.ts`: boundary HTTP, Origin, body limit, cookie, error dan cache.
- `src/server/config.ts`: validasi environment dan pemisahan local/production.
- `src/app/api/events/`, `src/app/api/uploads/`: route handlers Next.js.

Tabel aktif: `events`, `event_capacities`, `guests`, `guest_sessions`, `guest_quotas`, `upload_batches`, `uploads`, `rate_limits`. Semua tabel privat mengaktifkan dan memaksa RLS. Tamu tidak diberi akses SQL, Supabase Auth, atau credential service role.

Foreign key komposit mengikat sesi, kuota, batch, dan upload ke guest pada event yang sama. Constraint membatasi `used_slots + reserved_slots <= 7`, nilai tidak negatif, kapasitas byte, dan kombinasi status/quota yang valid. Angka kuota tidak dibaca dari body, localStorage, atau cookie.

### Akun database

Migrasi membutuhkan akun pemilik schema dengan izin membuat role. Migrasi membuat role `wcm_backend` **NOLOGIN**, bukan akun dengan password bawaan. Runtime harus memakai akun login terpisah, tanpa superuser/createdb/createrole/replication/BYPASSRLS dan bukan pemilik schema. Berikan membership `wcm_backend` kepada akun runtime melalui administrator database.

Contoh perintah membership, setelah akun runtime dibuat secara aman:

```sql
GRANT wcm_backend TO your_runtime_role;
```

Ganti `your_runtime_role` dengan akun yang benar; password disediakan melalui fasilitas secret penyedia database, bukan source atau chat. Role runtime mendapat DML pada schema `wcm` melalui policy backend. Ini boundary server, bukan policy yang mengizinkan tamu membaca semua baris. Pemeriksaan kepemilikan tetap dilakukan API.

Server memverifikasi role runtime sebelum melayani API dan menolak akun privileged/schema owner. Setelah memperbaiki kredensial atau membership, restart aplikasi. Migrasi/seed operasional tidak dijalankan otomatis dari request tamu. Jangan memakai `db:push` pada deployment; perubahan tabel/policy berikutnya harus melalui migrasi yang direview.

## Konfigurasi

`.env.example` tidak berisi credential. Tanpa konfigurasi lengkap, API mengembalikan **503 BACKEND_UNAVAILABLE**, bukan kuota palsu atau fallback ke database memori.

| Environment | Keterangan |
| --- | --- |
| `DATABASE_URL` | Akun runtime; tidak memakai awalan NEXT_PUBLIC |
| `DATABASE_MIGRATION_URL` | Akun migrasi terpisah, hanya untuk CLI/CI migrasi |
| `APP_ORIGIN` | Origin tepercaya untuk POST, tanpa path/query/credential |
| `BACKEND_ENV=local` | Hanya origin dan database loopback, khusus development/sandbox |
| `BACKEND_ENV=production` | Memerlukan origin HTTPS dan URL PostgreSQL `sslmode=verify-full` |
| `SESSION_TTL_SECONDS` | Default 2.592.000 detik (30 hari), konfigurasi maksimum 365 hari |

URL database hanya menerima query `sslmode`; opsi pengalihan host atau SSL ganda ditolak. Produksi memverifikasi sertifikat melalui driver PostgreSQL dan TLS standar. Siapkan trust/CA sesuai penyedia database; jangan menonaktifkan verifikasi sertifikat. Driver memakai `prepare: false` untuk kompatibilitas transaction pooler. Koneksi TLS remote dan konfigurasi Supabase nyata belum diuji karena akun belum disediakan.

`APP_ORIGIN` adalah konfigurasi server yang berbeda dari `NEXT_PUBLIC_SITE_URL`. Keduanya harus konsisten pada deployment final. Jangan mengambil origin tepercaya dari Host/X-Forwarded-Host kiriman request. Development HTTP hanya loopback; akses backend dari HP memerlukan konfigurasi HTTPS staging/production, bukan mode local pada IP LAN.

```bash
bun run db:migrate
bun run db:seed
bun run db:cleanup
```

Seed hanya membuat acara contoh `alya-raka` dengan reservasi **ditutup**, kapasitas contoh 1 GiB, serta data bertanda demo. Seed tidak menimpa acara yang sudah dikonfigurasi. Kapasitas contoh bukan hasil pengukuran storage atau keputusan kapasitas acara produksi. Perubahan batas tujuh foto memerlukan migrasi dan keputusan produk.

## Mencoba tanpa akun cloud atau Docker

```bash
bun install --frozen-lockfile
bun run build
bun run backend:sandbox --open-reservations
```

Sandbox menjalankan PostgreSQL asli sementara dan production build Next.js pada **http://127.0.0.1:3020**, terikat ke loopback. Server pengguna di 3000 tidak dihentikan. `--open-reservations` membuka metadata reservasi selama satu jam, bukan transfer file. Tanpa flag tersebut, seed tetap ditutup. Data sandbox dihapus saat berhenti; jangan memakainya untuk acara atau arsip.

Ganti port dengan `BACKEND_SANDBOX_PORT=3021`. Tidak ada credential yang dicetak atau `.env.local` yang diubah. Package `embedded-postgres` hanya dev dependency, dengan binary PostgreSQL native. Helper mengembalikan symlink package yang dibutuhkan tanpa mengaktifkan lifecycle script npm secara global. Jalankan sebagai user OS non-root; helper tidak membuat akun OS, menjalankan sudo, atau memulai Docker daemon.

Contoh terminal lain, simpan cookie di file lokal yang tidak dibagikan:

```bash
umask 077
curl -i -c /tmp/wcm-cookie.txt \
  -H 'Origin: http://127.0.0.1:3020' \
  -X POST http://127.0.0.1:3020/api/events/alya-raka/session

curl -b /tmp/wcm-cookie.txt \
  http://127.0.0.1:3020/api/events/alya-raka/me/quota

curl -b /tmp/wcm-cookie.txt \
  -H 'Origin: http://127.0.0.1:3020' \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: example-reservation-0001' \
  --data '{"consentVersion":"photo-sharing-v1","files":[{"name":"contoh.jpg","mimeType":"image/jpeg","size":1200,"source":"photo"}]}' \
  http://127.0.0.1:3020/api/events/alya-raka/uploads/reserve
```

Contoh tersebut hanya metadata JSON. Tidak mengirim `contoh.jpg` atau file foto lain. Hapus file cookie percobaan setelah selesai. `photo-sharing-v1` adalah versi kontrak consent fondasi; teks privasi/retensi produksi tetap harus disetujui sebelum uploader diaktifkan.

## Kontrak API aktif

Semua respons API mempunyai `requestId`; error berbentuk `{code,message,requestId,retryable}`. Tidak ada stack trace, token, URL database, atau object key di body respons. Cookie hanya dikirim melalui Set-Cookie HttpOnly.

| Method/rute | Perilaku |
| --- | --- |
| `GET /api/events/{slug}` | Konfigurasi publik dan capability; tidak membuat sesi |
| `POST /api/events/{slug}/session` | Body kosong/{}; membuat atau memakai kembali sesi yang valid |
| `POST /api/events/{slug}/session/refresh` | Rotasi token valid dengan guest dan kuota yang sama |
| `GET /api/events/{slug}/me/quota` | Kuota sendiri, sesi wajib, tanpa membuat guest baru |
| `POST /api/events/{slug}/uploads/reserve` | Metadata JSON, consent version, Idempotency-Key wajib |
| `GET /api/uploads/{id}` | Status sendiri; ID asing/tidak dikenal tidak membocorkan record |
| `POST /api/uploads/{id}/cancel` | Hanya pemilik dan reservasi belum committed; pengulangan tidak mengembalikan slot dua kali |

Body dibatasi 8 KiB, termasuk stream tanpa Content-Length. Metadata file JPEG/PNG/WebP menerima deklarasi 1 byte–10 MiB per file, 1–7 file per batch, nama maksimum 255 karakter tanpa path/control character, dan source `photo`/`twibbon`. **Deklarasi bukan validasi binary.** MIME, signature, animasi, EXIF dan decoded pixels baru diperiksa ketika pipeline media dibuat.

POST memerlukan Origin persis `APP_ORIGIN` dan menolak Sec-Fetch-Site cross-site. GET/POST menggunakan `Cache-Control: private, no-store`, Vary Cookie/Origin dan nosniff. Tidak ada CORS lintas origin yang dibuka.

Kode utama: 401 sesi tidak valid, 403 Origin/jadwal ditolak, 404 status bukan milik sendiri, 409 kuota/kapasitas/idempotensi, 413 body berlebih, 415 bukan JSON, 422 metadata salah, 429 batas permintaan, 503 konfigurasi/koneksi belum siap.

## Sesi dan batas identitas

Produksi memakai `__Host-wcm-{publicId}` dengan Secure, HttpOnly, SameSite=Lax, Path=/, tanpa Domain. Local memakai nama `wcm-dev-{publicId}` yang berbeda. Token acak berasal dari `node:crypto`; database hanya menyimpan digest SHA-256 standar. Tidak ada implementasi algoritme kriptografi sendiri, token di JSON/localStorage, email, fingerprint, atau pengenalan hardware.

Cookie valid dipakai kembali; sesi invalid/kedaluwarsa/revoked/guest nonaktif ditolak tanpa diam-diam membuat kuota baru. Rotasi valid mempertahankan guest. Kuota untuk respons sesi dihitung di transaksi yang sama agar kegagalan query lanjutan tidak mencabut token sebelum respons disiapkan.

Rotasi langsung mencabut token lama. Jika respons rotasi hilang di jaringan, credential baru dapat hilang seperti ketika cookie dihapus; pemulihan/grace period dan sinkronisasi bootstrap antartab perlu diselesaikan bersama integrasi client sebelum produksi. Dua bootstrap tanpa cookie yang benar-benar bersamaan dapat membuat identitas berbeda; server tidak mempunyai identitas hardware untuk menyatukannya. Client berikutnya harus mengoordinasikan bootstrap antartab, lalu memakai cookie yang sama sebelum reservasi.

Menghapus cookie, incognito, profil/browser lain, atau cookie kedaluwarsa dapat menghasilkan identitas baru. Tidak menjanjikan satu kuota mutlak per perangkat/manusia. Default TTL dan retensi perlu dicocokkan dengan jendela acara dan pemberitahuan privasi.

## Kuota, kapasitas, dan transaksi

Urutan lock: **event, kapasitas acara, kuota guest, lalu record upload**. Sesi dan status guest diperiksa kembali di transaksi mutasi. Jam database digunakan untuk jendela dan expiry, bukan timestamp dari client. Penguncian baris event membuat jalur mutasi acara terserialisasi; ini pilihan konservatif fondasi, bukan klaim throughput venue.

- Reserved + committed maksimal tujuh, gabungan foto biasa dan twibbon.
- Reservasi berlaku 15 menit. Pembacaan kuota/status atau reservasi baru mematerialisasikan expiry milik sendiri; CLI cleanup juga tersedia untuk seluruh acara dalam batch.
- Key idempotensi berlaku per event/guest. Body berbeda dengan key sama menghasilkan konflik. Replay batch yang sudah expired/cancelled mengembalikan status lama, bukan membuat reservasi baru; tindakan baru memerlukan key baru.
- Cancel/expiry melepaskan slot dan kapasitas tepat sekali. Commit internal memindahkan reserved ke used; pending review tetap memakai slot dan tidak dapat di-cancel untuk mengembalikan kuota.
- Setiap reservasi mencadangkan anggaran konservatif **14 MiB** (maksimum input 10 + output 3 + thumbnail 1). Commit mempertahankan charge tersebut agar raw input yang belum dibersihkan tidak menyebabkan kapasitas terhitung terlalu kecil. Ini ledger anggaran, bukan pengukuran pemakaian Drive atau bukti file sudah tersimpan.
- Kapasitas acara berlaku lintas guest. Check SQL menjadi penjaga tambahan; ledger agregat dikelola service dalam transaksi.

Rate limit tersimpan di PostgreSQL, bukan memori proses: 600 request sesi per menit per event, 120 request kuota/reservasi/status per menit per guest, dan maksimum default 10.000 guest anonim diterbitkan per event. Ini batas operasional awal, bukan statistik tamu atau hasil load test. Retry-After dikembalikan pada 429. Tidak menggunakan IP sebagai identitas. Batas edge/network dan perlindungan abuse terdistribusi yang lebih lengkap tetap diperlukan sebelum publikasi.

## Bukti pengujian

`bun run test:backend` membuat production build dan menjalankan **74 integration test** (46 C1 ditambah 28 admin C2) pada PostgreSQL asli sementara, akun runtime non-owner/non-BYPASSRLS, dua connection pool, dan proses Next.js HTTP yang terpisah. Tidak memakai database atau credential pengguna.

Yang diperiksa:

- Migrasi diulang, seed tidak menimpa konfigurasi, dua belas tabel memaksa RLS.
- Role tak tepercaya tetap tidak membaca/menulis meskipun diberi grant tabel secara sengaja di fixture.
- Runtime privileged ditolak; sesi token hanya disimpan sebagai digest.
- Reuse, rotasi, expiry, revoked, disabled guest, token lintas event, serta cookie hilang.
- Tujuh foto/twibbon gabungan; dua pool dan dua klien HTTP tidak sama-sama mendapat slot terakhir.
- Retry idempoten concurrent, konflik body, dan namespace key per guest.
- Kapasitas byte lintas guest; jadwal closed/future/ended.
- Cancel/commit/expiry/cleanup berulang dan bersamaan; tidak ada saldo negatif atau revival reservasi.
- Identitas dan kuota bertahan setelah proses Next.js direstart.
- Origin, HttpOnly, no-store, body streaming terlalu besar, metadata salah, lookup pemilik, 429 dan mode tanpa konfigurasi.
- Endpoint reservasi tidak menerima binary dan tidak menyediakan finalize publik.

Typecheck, lint, unit test, build, integration, dan dependency audit dijalankan dengan Bun. Override esbuild 0.28.2 menghilangkan dependency dev transitive yang terkena advisory; generator Drizzle dan suite diuji ulang. Tidak mengklaim sertifikasi keamanan, load test, TLS remote, atau koneksi Drive.

## Uji OAuth terpisah dari fondasi

Alat lokal `bun run drive:check` sekarang dapat dipakai untuk menguji persetujuan Google dan membaca metadata kuota tanpa database, token persisten, atau operasi file. Listener alat lokal terpisah dari Next.js; callback aplikasi C2 memakai path yang sama tetapi wajib sesi admin, MFA, membership, state dan PKCE. Keduanya tidak dijalankan pada port yang sama secara bersamaan. API fondasi tetap mengembalikan `driveConnected: false`. Lihat [panduan uji Google Drive](GOOGLE-DRIVE-CHECK.md).

## Langkah berikutnya

1. Siapkan project PostgreSQL/Supabase, akun migrasi/runtime, origin HTTPS staging, serta jendela/kapasitas/retensi yang disetujui. Jangan menaruh credential di chat.
2. Implementasikan private staging, signed upload terbatas, validasi/normalisasi worker, pemeriksaan keberadaan output, outbox dan cleanup binary.
3. Integrasikan client sesi/reservasi/transfer/status dengan koordinasi bootstrap antartab dan penanganan rotasi/jaringan; baru ganti label/demo storage dengan alur server nyata.
4. Konfigurasikan Auth/MFA admin dan Secret Manager C2 pada akun nyata; tambahkan moderasi dan publikasi Google Drive.
5. Sebelum rilis, review privasi/consent/hak aset, edge rate limit, retensi, backup/restore, akses album, perangkat fisik, dan domain/QR final.

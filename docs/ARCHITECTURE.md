# Arsitektur aplikasi

Status: rancangan arsitektur MVP produksi. Demo Next.js dengan penyimpanan browser sudah tersedia. Fondasi C1 (PostgreSQL, sesi anonim, ledger/reservasi kuota, dan boundary API) sudah diimplementasikan; C2 menambahkan kode admin/MFA dan credential Drive melalui Secret Manager, dengan aktivasi cloud yang masih menunggu konfigurasi. Transfer media, worker dan publikasi album Drive masih merupakan rancangan produksi. Implementasi dan perbedaannya dari target lengkap dijelaskan dalam [fondasi backend](BACKEND-FOUNDATION.md). Lihat [status demo](DEMO-STATUS.md). Aturan produk mengikuti [PRD](PRD.md).

## 1. Pilihan tech stack

| Lapisan | Rekomendasi | Alasan |
| --- | --- | --- |
| Web | Next.js App Router + TypeScript strict | SSR untuk undangan, interaksi React untuk editor dan upload |
| Styling | Tailwind CSS + CSS custom properties | Token terpusat dan layout responsif; ornamen memakai CSS/aset terpisah |
| Motion | CSS, ditambah Motion for React hanya bila perlu | Pembukaan terarah tanpa membebani semua halaman |
| Validasi | Zod pada input API dan konfigurasi | Kontrak request jelas, pemeriksaan tetap di server |
| Database | Supabase PostgreSQL | Transaksi, constraint, RLS, dan antrean pekerjaan persisten |
| Akses data server | Drizzle ORM + migrasi SQL | Tipe TypeScript dan SQL eksplisit untuk penguncian kuota |
| Identitas tamu | Sesi anonim server + cookie HttpOnly | Tanpa login, Gmail, OTP, atau fingerprinting; kuota per browser |
| Identitas admin | Supabase Auth + MFA/TOTP | Login hanya untuk pengelola; koneksi OAuth Drive terpisah |
| Staging media | Supabase Storage bucket privat | Browser upload langsung, tidak melewati batas body serverless |
| Album final | Google Drive API v3 | Album dimiliki penyelenggara, bukan akun tamu |
| Worker media | Container Node.js di Cloud Run Jobs + Sharp | Normalisasi gambar dan retry Drive di luar request web |
| Penjadwal | Cloud Scheduler | Menjalankan batch worker secara berkala dan cleanup |
| Rate limit | Upstash Redis | Pembatasan lintas instance; bukan sumber kebenaran kuota foto |
| QR | Library `qrcode`, ekspor PNG/SVG | Encode URL aplikasi secara lokal, tidak perlu layanan QR eksternal |
| Pengujian | Vitest, Playwright, axe-core | Unit, integrasi, UI, dan pemeriksaan aksesibilitas |
| Hosting web | Vercel | Preview dan hosting Next.js; worker berat dipisahkan |

Versi stabil dan kompatibel dipilih saat scaffold, lalu dikunci di lockfile. Ini bukan klaim bahwa versi tertentu sudah terpasang. Region web, database, dan worker dipilih sedekat mungkin dengan pengguna dan saling berdekatan setelah memeriksa ketersediaan layanan.

Alternatif VPS satu container dapat mengurangi jumlah vendor, tetapi memindahkan tanggung jawab backup, patching, TLS, dan worker ke pengelola. Tidak diperlukan untuk demo lokal.

## 2. Diagram alur

```mermaid
flowchart TD
    Guest[Browser tamu] --> Web[Next.js / Vercel]
    Admin --> Auth[Supabase Auth khusus admin]
    Web --> DB[(PostgreSQL)]
    Web --> Limit[Redis rate limit]
    Guest -->|signed upload terbatas| Staging[Storage privat]
    Scheduler[Cloud Scheduler] --> Worker[Cloud Run Job]
    Worker --> DB
    Worker --> Staging
    Worker -->|OAuth penyelenggara| Drive[Google Drive album acara]
    Admin[Admin dengan MFA] --> Web
    Web -->|media approved sesuai kebijakan| Gallery[Galeri acara]
    Gallery --> Staging
```

Worker polling pekerjaan database berstatus siap melalui lease. Worker tidak berjalan di background setelah response Vercel selesai. Cloud Scheduler memanggil eksekusi Cloud Run Job menggunakan IAM; overlapping executions tetap aman karena claim pekerjaan atomik.

## 3. Batas kepercayaan

- Browser hanya dipercaya sebagai input, bukan sebagai otoritas jumlah kuota, ukuran file, atau keberhasilan Drive. Token cookie adalah bukti kepemilikan sesi anonim, bukan identitas orang/perangkat fisik.
- Resolve sesi tamu di server dari token cookie yang valid dan event yang cocok; jangan percaya `guest_id` dari request body. Session admin diverifikasi dengan Supabase server SDK.
- Tamu hanya dapat membaca status unggahan milik sesi sendiri. Akses media bersama mengikuti kebijakan album terpisah; cookie anonim tidak menjadikan album privat khusus peserta acara.
- Pengunjung tidak dapat memilih Drive folder ID, object key, atau event ID di luar haknya.
- Semua tabel sensitif menggunakan RLS. Backend privileged tetap memeriksa otorisasi karena service role dapat melewati RLS.
- Koneksi admin wajib memverifikasi membership acara dan tingkat autentikasi MFA pada setiap aksi sensitif.
- Bucket staging tidak mempunyai public URL. Pemberian signed upload hanya untuk object key acak yang sudah dialokasikan server, tanpa upsert.
- Rahasia OAuth dan service role tidak pernah masuk bundle browser, URL, log, atau QR.

## 4. Model data

Seluruh ID internal memakai UUID; waktu memakai `timestamptz`. Slug dan public event ID bukan credential.

| Tabel | Kolom utama dan relasi |
| --- | --- |
| `events` | `id`, `slug unique`, `public_id unique`, judul, zona waktu, jadwal, venue, `upload_opens_at`, `upload_closes_at`, `upload_enabled`, `max_guest_photos default 7`, `max_event_bytes`, `visibility`, `retention_at` |
| `event_admins` | `event_id`, `auth_user_id`, `role`, unique pasangan |
| `guests` | `id`, `event_id`, `created_at`, `disabled_at`; record anonim per browser/event, tanpa Gmail, token undangan personal, atau ID hardware |
| `guest_sessions` | `id`, `event_id`, `guest_id`, `token_digest unique`, `created_at`, `expires_at`, `revoked_at`; satu guest dapat mempertahankan kuota saat token dirotasi |
| `guest_quotas` | `event_id`, `guest_id`, `used_slots`, `reserved_slots`, unique pasangan, check nilai tidak negatif dan total ≤ 7 |
| `uploads` | `id`, `event_id`, `guest_id`, `source`, `status`, `quota_state`, `object_key`, ukuran input/output, MIME hasil, dimensi, `drive_file_id nullable`, `reservation_expires_at`, `error_code`, timestamps |
| `idempotency_requests` | `event_id`, `guest_id`, `key`, digest payload, referensi upload/batch, unique ketiganya |
| `twibbon_templates` | `id`, `event_id`, nama, rasio, dimensi ekspor, asset key/version, crop safe area, `active` |
| `drive_connections` | `id`, `owner_admin_id`, referensi secret token, Google account ID, scopes, status |
| `event_drive_targets` | `event_id unique`, `connection_id`, `album_folder_id`, mode sharing, status pemeriksaan izin |
| `jobs` | `id`, `upload_id`, `kind`, `status`, `attempts`, `run_after`, `lease_until`, `lease_owner`, unique pekerjaan aktif logis |
| `audit_logs` | pelaku, event, aksi, target, metadata tersanitasi, waktu |
| `asset_licenses` | asset key, sumber asli, pembuat, lisensi, URL bukti, tanggal verifikasi, atribusi |

Constraint tambahan:

- Foreign key komposit pada `guest_sessions(event_id, guest_id)` harus menunjuk guest pada event yang sama. Token sesi unik tidak boleh mengakses event lain. `guest_id` yang dikirim client bukan credential.
- Foreign key komposit mengikat upload dan kuota ke guest di event yang sama; tidak hanya foreign key `guest_id` tanpa pemeriksaan event.
- `uploads.drive_file_id` unique jika terisi. Index status pekerjaan dan `run_after`; index upload pada event, guest, dan waktu.
- `quota_state` bernilai `reserved`, `committed`, atau `released`. Status publikasi tidak boleh sendirian menentukan hitungan kuota.
- Check kuota 7 untuk MVP tetap. Perubahan batas memerlukan migrasi dan perubahan PRD, bukan hanya perubahan variabel client.
- Kuota total byte acara memiliki ledger reservasi sendiri dan lock pada baris kapasitas acara, termasuk alokasi normalisasi dan thumbnail. Batas foto tidak menggantikan batas byte.

Token sesi anonim dibuat menggunakan generator acak kriptografis dan fasilitas hash standar dari library/platform yang mapan. Simpan digest di database, bukan token mentah. Tidak merancang algoritme kriptografi sendiri. Token adalah bearer credential untuk sesi tamu, bukan pengenal hardware.

## 5. Sesi tamu anonim tanpa login

1. QR membuka acara. Sebelum operasi kuota/upload, client memanggil `POST /api/events/{slug}/session` sekali dan menunggu hasilnya. Tidak meminta email, login Google, OTP, atau kode personal.
2. Jika cookie masih valid, server memakai `guest_id` yang sama. Browser baru memperoleh guest anonim, kuota awal, dan token sesi acak dalam cookie event-scoped. Reservasi ulang dan pergantian halaman tidak membuat identitas baru.
3. Produksi memakai cookie bernama `__Host-wcm-{publicEventId}` dengan `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, tanpa `Domain`. Event pada sesi tetap diperiksa server. Development HTTP lokal memakai konfigurasi cookie development yang jelas terpisah dari produksi.
4. Cookie hanya berisi token acak, tidak berisi hitungan kuota, email, foto, atau ID perangkat. Token tidak ditaruh di localStorage, query URL, atau QR. Perubahan state memakai POST dengan pemeriksaan Origin/CSRF; GET tidak menerbitkan sesi baru.
5. Masa berlaku mencakup periode upload dan pemulihan yang disetujui. Rotasi/refresh token yang masih dapat divalidasi mempertahankan `guest_id` dan kuota; tidak mereset hitungan. Jika cookie hilang, tidak ada akun untuk memulihkan identitas lama.
6. Dua tab yang berbagi cookie memakai kuota yang sama. Browser/profil lain, incognito, atau penghapusan cookie dapat memperoleh guest baru pada perangkat yang sama. Ini keterbatasan yang disetujui, bukan pembatasan mutlak per perangkat atau manusia.
7. Batasi penerbitan sesi dan upload dengan rate limit yang mempertimbangkan ratusan tamu di satu IP Wi-Fi venue. Gunakan batas byte total acara, moderasi, dan penutupan upload sebagai pengaman kapasitas. IP bukan identitas dan tidak boleh menjadi satu-satunya pembatas.
8. Jangan gunakan fingerprinting, IMEI, MAC address, atau penggabungan atribut browser untuk memulihkan cookie yang dihapus. Tampilkan pemberitahuan cookie fungsional dan retensi yang sesuai.

Mengunduh twibbon lokal tidak memerlukan sesi tamu. Login dan MFA tetap wajib untuk admin; hanya penyelenggara yang menghubungkan akun Google Drive melalui OAuth.

## 6. Reservasi dan upload yang konsisten

### Reservasi batch

`POST /api/events/{slug}/uploads/reserve` menerima metadata file, consent version, dan `Idempotency-Key`. Maksimal satu batch sebesar sisa kuota; metadata bukan bukti tipe file.

Dalam satu transaksi:

1. Resolve sesi cookie anonim di server; validasi event, status guest, periode acara, consent, jumlah dan ukuran yang diumumkan.
2. Cari idempotency key dalam scope tamu/acara. Payload berbeda dengan key sama menghasilkan konflik; payload sama mengembalikan reservasi sebelumnya.
3. Lock baris kapasitas acara, lalu baris kuota tamu dengan urutan lock konsisten di seluruh jalur mutasi.
4. Pastikan `used_slots + reserved_slots + requested_count <= 7` dan anggaran byte belum terlampaui.
5. Buat record upload, object key unik, dan reservasi 15 menit sebagai nilai awal konfigurasi.
6. Commit. Baru setelah itu terbitkan signed upload token dengan masa berlaku terbatas.

Penerbitan token yang gagal boleh diulang dengan key yang sama. Tidak ada pengurangan kuota di client.

### Transfer dan finalize

Browser upload langsung ke bucket privat. Batas bucket menolak object melebihi 10 MiB; size dan decoded dimensions tetap diverifikasi worker. Request finalize hanya menandai bahwa object perlu diperiksa, tidak memercayai klaim browser bahwa file valid.

Worker mengunduh object dengan batas stream, memeriksa signature dan decode, batas dimensi/piksel/frame, memperbaiki orientasi EXIF, menghapus metadata termasuk GPS, menormalisasi JPEG, dan membuat thumbnail. File animasi, SVG upload, format tidak didukung, atau hasil melebihi batas ditolak. Batas CPU, memory, timeout, dan concurrency membatasi dampak file berbahaya.

Setelah output valid tersimpan secara privat, transaksi memindahkan satu slot `reserved` ke `committed` dan status menjadi `pending_review`. Worker hanya boleh melakukan ini bila reservation masih aktif. Setelah commit, input mentah dihapus oleh pekerjaan cleanup yang idempoten.

Cleanup reservasi memakai lock dan conditional update yang sama. Worker yang selesai setelah reservasi dilepas tidak boleh menghidupkan kembali upload. Object yang terlambat muncul dibersihkan sebagai orphan, bukan diterbitkan.

## 7. State machine dan moderasi

```text
reserved -> uploaded -> processing -> pending_review -> publishing -> synced
     |          |           |
     +----------+-----------+-> failed / expired

pending_review -> rejected
publishing -> retry_wait -> publishing
synced -> removal_requested -> removed
```

- `failed` sebelum pending review dan `expired`: lepaskan slot tepat sekali.
- `pending_review`, `rejected`, `publishing`, `retry_wait`, `synced`, dan `removed`: slot committed tetap dihitung.
- Transisi terminal ditolak jika dipanggil ulang; respons mengembalikan state terbaru.
- Penulisan perubahan status dan pekerjaan terkait berada dalam transaksi/outbox database yang sama.
- Moderasi manual adalah default MVP. Tidak mengklaim ada deteksi otomatis foto sensitif.
- Status publik tetap sederhana: diterima, menunggu pemeriksaan, dikirim ke album, tersimpan, tidak diterbitkan, gagal.

Admin dapat menutup upload atau menaikkan kapasitas byte acara, tetapi tidak diam-diam menghapus batas 7 foto. Setiap override kebijakan memerlukan keputusan produk dan audit.

## 8. Google Drive

Alat diagnosis OAuth lokal sudah tersedia terpisah dari aplikasi melalui `bun run drive:check`. Alat hanya menguji persetujuan dan metadata kuota, tanpa token persisten atau operasi file. Panel admin, verifikasi MFA/membership, callback aplikasi, dan persistensi referensi credential sudah diimplementasikan pada C2; lihat [panduan admin/Drive](ADMIN-DRIVE.md). Konfigurasi Auth/Secret Manager nyata dan publikasi file di bawah masih merupakan target berikutnya. Lihat juga [panduan uji koneksi lokal](GOOGLE-DRIVE-CHECK.md).

### Akun dan izin

Gunakan OAuth akun penyelenggara dengan offline access melalui library Google resmi. Usulan scope minimum `drive.file`: aplikasi membuat folder album acara dan mengelola file yang dibuat/dipilih untuk aplikasi. Pemakaian folder lama membutuhkan Google Picker serta validasi akses; folder ID yang diketik tidak otomatis memberi akses melalui scope tersebut.

Refresh token disimpan terenkripsi melalui secret manager atau fasilitas KMS yang sudah mapan, dengan referensi di database. Verifikasi state OAuth, redirect URI allowlist, dan gunakan mekanisme PKCE library bila didukung alur yang dipilih. Jangan merancang protokol OAuth atau enkripsi sendiri.

Service account bukan pilihan default untuk My Drive pribadi: kepemilikan dan kuota storage tidak sama dengan akun pengguna. Workspace Shared Drive bisa menjadi opsi terpisah setelah kebijakan organisasi diverifikasi.

Scope `drive.file` tidak memberi aplikasi akses otomatis ke foto yang ditambahkan fotografer secara manual. Foto resmi untuk galeri aplikasi harus masuk melalui admin aplikasi, atau diimpor memakai pemilihan file yang memberi aplikasi akses. Folder Drive langsung tetap menampilkan file sesuai izin Google.

### Publikasi dan retry

- Worker hanya memublikasikan foto yang disetujui ke `album_folder_id` tersimpan di server.
- Tulis `appProperties` seperti `eventId` dan `uploadId` saat create file. Nama file acak tidak menyertakan email atau token sesi.
- Gunakan resumable upload bila sesuai; jangan mengirim session URI Drive ke tamu.
- Pada timeout setelah create, cari hasil memakai `appProperties` sebelum create ulang. Drive tidak menyediakan jaminan exactly-once lintas transaksi database.
- Claim job dengan lease, retry exponential backoff + jitter, hormati `Retry-After`, dan lakukan rekonsiliasi berkala terhadap kemungkinan file ganda. Simpan satu canonical file dan hapus duplikat hanya setelah verifikasi.
- OAuth invalid, storage penuh, atau izin folder hilang menghentikan retry agresif dan memberi peringatan admin.
- Foto baru berstatus `synced` setelah respons Drive dan metadata berhasil dicatat. Jangan merilis slot ketika hanya sinkronisasi yang tertunda.

Folder album tidak berisi staging. Membuat subfolder “pending” di bawah album bersama tidak melindungi file karena izin dapat diwariskan.

### Menampilkan album

Jangan memakai hotlink thumbnail Drive sebagai backend galeri. Thumbnail tersanitasi disimpan di storage privat. URL bertanda tangan berumur pendek hanya diterbitkan sesuai kebijakan album yang diaktifkan admin; sebelum kebijakan disetujui, akses bersama tetap ditutup. Mode siapa pun dengan tautan bukan galeri privat khusus peserta, dan cookie anonim tidak membuktikan kehadiran. Signed URL bersifat bearer dan bisa diteruskan selama masa berlakunya; ini bukan perlindungan terhadap screenshot atau download.

Galeri MVP menampilkan thumbnail dengan tautan “Buka di Google Drive” bila izin folder mengizinkan. Download full-resolution berlangsung dari Drive, bukan proxy 3 MiB melalui serverless. Dashboard harus menyatakan jika galeri aplikasi aktif tetapi folder Drive belum dibagikan.

## 9. Kontrak API awal

Tabel berikut adalah target keseluruhan. Rute sesi, kuota, reservasi metadata, status sendiri, dan cancel sudah tersedia; refresh sesi juga tersedia. Reservasi saat ini **tidak** menerbitkan signed upload dan tidak menerima file. Capability menyatakan transfer media/Drive belum aktif. Detail kontrak aktif ada di [fondasi backend](BACKEND-FOUNDATION.md).

| Method dan rute | Fungsi / penjagaan |
| --- | --- |
| `GET /api/events/{slug}` | Konfigurasi publik tanpa token, kontak privat, atau daftar tamu |
| `POST /api/events/{slug}/session` | Pakai sesi cookie yang valid atau terbitkan guest anonim; rate limit dan Origin/CSRF check; tanpa login |
| `GET /api/events/{slug}/me/quota` | Kuota server untuk guest sendiri, no-store |
| `POST /api/events/{slug}/uploads/reserve` | Reservasi batch atomik dan signed upload |
| `POST /api/uploads/{id}/finalize` | Verifikasi kepemilikan, antrekan pemeriksaan idempoten |
| `POST /api/uploads/{id}/cancel` | Batalkan hanya state yang masih dapat dibatalkan, lewat transaksi |
| `GET /api/uploads/{id}` | Status milik sendiri atau admin |
| `GET /api/events/{slug}/album` | Cursor pagination, media approved, kebijakan akses album; cookie anonim bukan bukti peserta |
| `GET /api/events/{slug}/twibbons` | Template aktif dan asset version |
| `POST /api/admin/events/{id}/uploads/{uploadId}/moderate` | Admin MFA, approve/reject dan audit |
| `POST /api/admin/events/{id}/qr` | Generate QR dari domain terkonfigurasi, bukan arbitrary redirect |
| `GET /api/admin/session` | Status auth/MFA/acara sendiri, tanpa token JSON |
| `POST /api/admin/login`, `/logout` | Supabase SDK, cookie HttpOnly, Origin dan rate limit |
| `POST /api/admin/mfa/enroll`, `/verify` | Penyiapan/verifikasi TOTP akun yang ditugaskan |
| `POST /api/admin/drive/connect` | Mulai OAuth hanya owner acara dengan MFA |
| `GET /api/admin/drive/callback` | Validasi OAuth, simpan koneksi |
| `POST /api/admin/drive/disconnect` | Owner/MFA, eventId tervalidasi; putus koneksi dan audit, credential menunggu cleanup |

Error memakai bentuk konsisten `{ code, message, requestId, retryable }`, tanpa stack trace atau detail rahasia. Gunakan 401 untuk sesi tamu/admin yang tidak valid (bukan mengarahkan tamu ke login), 403 akses ditolak, 409 konflik kuota/idempotensi, 413 ukuran, 415 format, 422 input, 429 rate limit, dan 503 gangguan layanan.

## 10. Storage, kapasitas, dan retensi

Asumsi perencanaan: 300 tamu × 7 foto × maksimum 3 MiB hasil = 6300 MiB, sekitar 6,15 GiB, belum termasuk foto resmi, thumbnail, file asli staging, dan cadangan. Bukan estimasi pemakaian aktual.

- Admin menetapkan batas total acara dan menyisakan kapasitas Drive untuk foto resmi.
- Informasi storage Drive akun bukan reservasi: file lain di akun bisa menghabiskan sisa kapasitas kapan saja.
- Input belum finalize/orphan: hapus paling lambat 24 jam setelah kedaluwarsa.
- Input sudah dinormalisasi: hapus setelah hasil tersanitasi tersimpan dan commit tercatat; cleanup diulang bila gagal.
- Foto ditolak: usulan hapus binary dalam 7 hari, simpan metadata minimum dan hitungan kuota.
- Foto menunggu review atau sinkronisasi: beri alert setelah 24 jam dan eskalasi sebelum 7 hari. Jangan otomatis menghapus satu-satunya salinan foto yang sudah diterima ketika Drive gagal; admin harus mengekspor, memulihkan koneksi, atau menyetujui penghapusan.
- Thumbnail approved: simpan sampai akhir retensi galeri, usulan 90 hari setelah acara.
- Foto final Drive: tetap milik penyelenggara; penutupan galeri tidak otomatis menghapus arsip Drive.
- Usulan data identitas tamu dan audit aplikasi: evaluasi penghapusan/anonymization setelah 90 hari, dengan periode dan alasan yang dicantumkan di pemberitahuan privasi.

Masa retensi ini adalah usulan, perlu persetujuan pemilik dan peninjauan kewajiban perlindungan data yang berlaku.

## 11. Keamanan operasional

TLS, CSP yang diuji terhadap canvas dan media, HSTS setelah domain stabil, validasi redirect, pembatasan penerbitan sesi anonim dan upload, secret rotation, serta log tanpa token/isi foto. Query dan object key tidak boleh digunakan sebagai otorisasi.

Backup database, storage staging, dan Drive adalah tiga hal berbeda. Backup database tidak otomatis mencadangkan foto; sinkronisasi Drive juga bukan backup independen. Restore harus diuji dengan objek media nyata di lingkungan staging. Detail deployment dan skenario uji ada di [rencana implementasi](IMPLEMENTATION.md).

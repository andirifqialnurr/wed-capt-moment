# Arsitektur aplikasi

Status: rancangan arsitektur MVP produksi. Demo Next.js dengan penyimpanan browser sudah tersedia, tetapi backend produksi dalam dokumen ini belum diimplementasikan. Lihat [status demo](DEMO-STATUS.md). Aturan produk mengikuti [PRD](PRD.md).

## 1. Pilihan tech stack

| Lapisan | Rekomendasi | Alasan |
| --- | --- | --- |
| Web | Next.js App Router + TypeScript strict | SSR untuk undangan, interaksi React untuk editor dan upload |
| Styling | Tailwind CSS + CSS custom properties | Token terpusat dan layout responsif; ornamen memakai CSS/aset terpisah |
| Motion | CSS, ditambah Motion for React hanya bila perlu | Pembukaan terarah tanpa membebani semua halaman |
| Validasi | Zod pada input API dan konfigurasi | Kontrak request jelas, pemeriksaan tetap di server |
| Database | Supabase PostgreSQL | Transaksi, constraint, RLS, dan antrean pekerjaan persisten |
| Akses data server | Drizzle ORM + migrasi SQL | Tipe TypeScript dan SQL eksplisit untuk penguncian kuota |
| Identitas | Supabase Auth email OTP; TOTP untuk admin | Tidak membuat sistem password sendiri |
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
    Guest --> Auth[Supabase Auth]
    Web --> DB[(PostgreSQL)]
    Web --> Limit[Redis rate limit]
    Guest -->|signed upload terbatas| Staging[Storage privat]
    Scheduler[Cloud Scheduler] --> Worker[Cloud Run Job]
    Worker --> DB
    Worker --> Staging
    Worker -->|OAuth penyelenggara| Drive[Google Drive album acara]
    Admin[Admin dengan MFA] --> Web
    Web -->|media terotorisasi| Gallery[Galeri khusus tamu]
    Gallery --> Staging
```

Worker polling pekerjaan database berstatus siap melalui lease. Worker tidak berjalan di background setelah response Vercel selesai. Cloud Scheduler memanggil eksekusi Cloud Run Job menggunakan IAM; overlapping executions tetap aman karena claim pekerjaan atomik.

## 3. Batas kepercayaan

- Browser hanya dipercaya sebagai input, bukan sebagai otoritas identitas, ukuran file, status pembayaran kuota, atau keberhasilan Drive.
- Verifikasi session menggunakan Supabase server SDK; jangan percaya `user_id` dari request body.
- Tamu hanya dapat membaca status unggahan sendiri dan media acara yang sudah disetujui.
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
| `guests` | `id`, `event_id`, `auth_user_id nullable`, nama tampilan opsional, `invitation_token_digest unique`, `claimed_at`, `disabled_at` |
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

- `guests(event_id, auth_user_id)` unique untuk nilai non-null.
- Foreign key komposit mengikat upload dan kuota ke guest di event yang sama; tidak hanya foreign key `guest_id` tanpa pemeriksaan event.
- `uploads.drive_file_id` unique jika terisi. Index status pekerjaan dan `run_after`; index upload pada event, guest, dan waktu.
- `quota_state` bernilai `reserved`, `committed`, atau `released`. Status publikasi tidak boleh sendirian menentukan hitungan kuota.
- Check kuota 7 untuk MVP tetap. Perubahan batas memerlukan migrasi dan perubahan PRD, bukan hanya perubahan variabel client.
- Kuota total byte acara memiliki ledger reservasi sendiri dan lock pada baris kapasitas acara, termasuk alokasi normalisasi dan thumbnail. Batas foto tidak menggantikan batas byte.

Token undangan acak berentropi tinggi diterbitkan per orang. Simpan hanya digest menggunakan fasilitas hash standar dari library yang mapan; tidak merancang algoritme kriptografi sendiri. Kode pendek tebakan manusia tidak dipakai sebagai bearer token. Jika ada kode bantuan, penerbitan dan penukarannya tetap dibatasi dan diaudit.

## 5. Identitas tamu dan klaim undangan

1. QR umum membuka acara, bukan membawa undangan personal atau membuat guest otomatis.
2. Tamu masuk melalui OTP email. Batasi pengiriman OTP per akun, IP, dan acara; gunakan respons yang tidak membocorkan status keanggotaan email.
3. Server menukar token undangan melalui POST dan mengikat guest ke `auth.uid()` dalam transaksi. Token yang sudah diklaim akun lain tidak bisa diklaim ulang.
4. Satu akun hanya memiliki satu guest pada acara tersebut. Undangan keluarga harus dipecah menjadi kode per individu bila batasnya per orang.
5. Session menggunakan cookie aman sesuai server SDK. State mutasi juga memeriksa Origin/CSRF dan tidak dilakukan melalui GET.
6. Token dalam personal invitation URL dibaca sekali, ditukar, lalu dibersihkan dari address bar. Terapkan `Referrer-Policy: no-referrer`, tanpa analytics pihak ketiga di rute penukaran.
7. Pemulihan akun dilakukan melalui OTP dan bantuan admin. Memindahkan akun guest tidak mereset `guest_id` atau kuotanya.

Tamu yang hanya ingin mengunduh twibbon tidak perlu melewati alur ini.

## 6. Reservasi dan upload yang konsisten

### Reservasi batch

`POST /api/events/{slug}/uploads/reserve` menerima metadata file, consent version, dan `Idempotency-Key`. Maksimal satu batch sebesar sisa kuota; metadata bukan bukti tipe file.

Dalam satu transaksi:

1. Validasi membership, periode acara, consent, jumlah dan ukuran yang diumumkan.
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

### Akun dan izin

Gunakan OAuth akun penyelenggara dengan offline access melalui library Google resmi. Usulan scope minimum `drive.file`: aplikasi membuat folder album acara dan mengelola file yang dibuat/dipilih untuk aplikasi. Pemakaian folder lama membutuhkan Google Picker serta validasi akses; folder ID yang diketik tidak otomatis memberi akses melalui scope tersebut.

Refresh token disimpan terenkripsi melalui secret manager atau fasilitas KMS yang sudah mapan, dengan referensi di database. Verifikasi state OAuth, redirect URI allowlist, dan gunakan mekanisme PKCE library bila didukung alur yang dipilih. Jangan merancang protokol OAuth atau enkripsi sendiri.

Service account bukan pilihan default untuk My Drive pribadi: kepemilikan dan kuota storage tidak sama dengan akun pengguna. Workspace Shared Drive bisa menjadi opsi terpisah setelah kebijakan organisasi diverifikasi.

Scope `drive.file` tidak memberi aplikasi akses otomatis ke foto yang ditambahkan fotografer secara manual. Foto resmi untuk galeri aplikasi harus masuk melalui admin aplikasi, atau diimpor memakai pemilihan file yang memberi aplikasi akses. Folder Drive langsung tetap menampilkan file sesuai izin Google.

### Publikasi dan retry

- Worker hanya memublikasikan foto yang disetujui ke `album_folder_id` tersimpan di server.
- Tulis `appProperties` seperti `eventId` dan `uploadId` saat create file. Nama file acak tidak menyertakan email atau token undangan.
- Gunakan resumable upload bila sesuai; jangan mengirim session URI Drive ke tamu.
- Pada timeout setelah create, cari hasil memakai `appProperties` sebelum create ulang. Drive tidak menyediakan jaminan exactly-once lintas transaksi database.
- Claim job dengan lease, retry exponential backoff + jitter, hormati `Retry-After`, dan lakukan rekonsiliasi berkala terhadap kemungkinan file ganda. Simpan satu canonical file dan hapus duplikat hanya setelah verifikasi.
- OAuth invalid, storage penuh, atau izin folder hilang menghentikan retry agresif dan memberi peringatan admin.
- Foto baru berstatus `synced` setelah respons Drive dan metadata berhasil dicatat. Jangan merilis slot ketika hanya sinkronisasi yang tertunda.

Folder album tidak berisi staging. Membuat subfolder “pending” di bawah album bersama tidak melindungi file karena izin dapat diwariskan.

### Menampilkan album

Jangan memakai hotlink thumbnail Drive sebagai backend galeri. Thumbnail tersanitasi disimpan di storage privat, lalu URL bertanda tangan berumur pendek diterbitkan setelah otorisasi tamu. Signed URL bersifat bearer dan bisa diteruskan selama masa berlakunya; ini bukan perlindungan terhadap screenshot atau download.

Galeri MVP menampilkan thumbnail dengan tautan “Buka di Google Drive” bila izin folder mengizinkan. Download full-resolution berlangsung dari Drive, bukan proxy 3 MiB melalui serverless. Dashboard harus menyatakan jika galeri aplikasi aktif tetapi folder Drive belum dibagikan.

## 9. Kontrak API awal

| Method dan rute | Fungsi / penjagaan |
| --- | --- |
| `GET /api/events/{slug}` | Konfigurasi publik tanpa token, kontak privat, atau daftar tamu |
| `POST /api/events/{slug}/claim` | Ikat kode ke user, rate limit, transaksi |
| `GET /api/events/{slug}/me/quota` | Kuota server untuk guest sendiri, no-store |
| `POST /api/events/{slug}/uploads/reserve` | Reservasi batch atomik dan signed upload |
| `POST /api/uploads/{id}/finalize` | Verifikasi kepemilikan, antrekan pemeriksaan idempoten |
| `POST /api/uploads/{id}/cancel` | Batalkan hanya state yang masih dapat dibatalkan, lewat transaksi |
| `GET /api/uploads/{id}` | Status milik sendiri atau admin |
| `GET /api/events/{slug}/album` | Cursor pagination, media approved, otorisasi acara |
| `GET /api/events/{slug}/twibbons` | Template aktif dan asset version |
| `POST /api/admin/events/{id}/uploads/{uploadId}/moderate` | Admin MFA, approve/reject dan audit |
| `POST /api/admin/events/{id}/qr` | Generate QR dari domain terkonfigurasi, bukan arbitrary redirect |
| `GET /api/admin/drive/connect` | Mulai OAuth hanya admin |
| `GET /api/admin/drive/callback` | Validasi OAuth, simpan koneksi |
| `POST /api/admin/events/{id}/drive/disconnect` | Putus koneksi, hentikan publikasi, audit |

Error memakai bentuk konsisten `{ code, message, requestId, retryable }`, tanpa stack trace atau detail rahasia. Gunakan 401 untuk belum login, 403 akses ditolak, 409 konflik kuota/idempotensi, 413 ukuran, 415 format, 422 input, 429 rate limit, dan 503 gangguan layanan.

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

TLS, CSP yang diuji terhadap canvas dan media, HSTS setelah domain stabil, validasi redirect, pembatasan OTP dan upload, secret rotation, serta log tanpa token/isi foto. Query dan object key tidak boleh digunakan sebagai otorisasi.

Backup database, storage staging, dan Drive adalah tiga hal berbeda. Backup database tidak otomatis mencadangkan foto; sinkronisasi Drive juga bukan backup independen. Restore harus diuji dengan objek media nyata di lingkungan staging. Detail deployment dan skenario uji ada di [rencana implementasi](IMPLEMENTATION.md).

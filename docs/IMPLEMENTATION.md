# Implementasi, pengujian, dan deployment

Status: dokumen rencana. Demo lokal pada tahap B sudah dibuat dan diuji, kecuali deployment publik. Status aktual dan batas penyerahan ada di [laporan demo](DEMO-STATUS.md). Fondasi backend C1 serta kode admin/MFA dan credential Drive C2 sudah tersedia dan diuji dengan provider fixture; aktivasi cloud nyata masih menunggu konfigurasi. Tahap C secara keseluruhan serta D–E belum selesai. Lihat [fondasi backend](BACKEND-FOUNDATION.md) untuk API yang aktif dan konfigurasi.

## 1. Tahapan pekerjaan

### Tahap A: persetujuan spesifikasi

Setujui arah floral, identitas demo, kebijakan kuota, identitas tamu, akses album, dan cara pengadaan musik. Nama/tanggal/venue nyata, kontak privasi, dan aset asli dapat menyusul; placeholder wajib terlihat pada demo.

Hasil: dokumen ini dan PRD yang diperbarui setelah keputusan pemilik.

### Tahap B: demo undangan dan studio lokal

1. Scaffold Next.js, TypeScript strict, lint, formatter, unit test, dan pipeline build.
2. Terapkan token dan shell responsif dari [design system](DESIGN-SYSTEM.md).
3. Buat satu contoh undangan dengan bunga, animasi pembukaan, jadwal, lokasi contoh, dan galeri berlisensi.
4. Implementasi tiga twibbon, crop, alternatif keyboard, serta ekspor PNG nyata.
5. Buat pemilih foto dengan kuota demo dan state upload yang secara eksplisit tidak mengirim ke Drive.
6. Tambahkan audio orisinal atau materi yang pengguna berhak gunakan setelah tersedia. Jangan membuat kontrol palsu bila audio belum siap.
7. Deploy demo dan hasilkan dua QR dari URL HTTPS demo.

Hasil: contoh website yang bisa dibuka dan hasil twibbon yang benar-benar bisa diunduh. Batas lokal hanyalah demonstrasi, bukan pengamanan produksi.

### Tahap C: data, identitas, dan upload produksi

**C1 selesai:** schema/migrasi PostgreSQL, RLS, akun runtime non-owner, sesi cookie anonim, kuota gabungan, reservasi idempoten, cancel/expiry/cleanup, serta integration test database dan HTTP. UI tetap demo lokal; binary belum diterima. PostgreSQL/Supabase persisten dan origin staging belum dikonfigurasi karena credential/domain belum tersedia.

**C2 kode tersedia:** panel admin, Supabase Auth/TOTP, membership acara, OAuth offline yang terikat sesi, Secret Manager, pemutusan koneksi dan cleanup credential. Provider nyata belum dikonfigurasi; [panduan C2](ADMIN-DRIVE.md) membedakan tes fixture dari aktivasi cloud.

**C3 berikutnya:** private staging, transfer file dan worker validasi/normalisasi, lalu integrasi client. Urutan admin didahulukan setelah uji koneksi Google oleh pemilik; media tidak dinyatakan aktif hanya karena credential tersedia. Ringkasan target tahap C tetap:

Migrasi database, RLS, role dan login admin dengan MFA, sesi tamu anonim melalui cookie HttpOnly tanpa login tamu, kuota transaksional per browser/acara, storage privat, worker normalisasi, retry, cleanup, dan daftar status tamu. Tidak ada alur OTP email atau klaim undangan personal untuk pengunggah.

Hasil: foto diterima secara persisten dan kuota diuji terhadap concurrency, belum menyatakan foto masuk Drive sebelum tahap berikutnya.

### Tahap D: Drive, moderasi, dan galeri

Dasar OAuth/credential penyelenggara tersedia di C2. Tahap D melanjutkan pembuatan folder, moderasi, jobs publikasi, rekonsiliasi, status Drive, dashboard gangguan, thumbnail privat, dan kebijakan akses folder. Uji OAuth terputus, Drive penuh, dan timeout ambigu.

Hasil: alur dari pemindaian QR sampai foto benar-benar tersimpan di Drive.

### Tahap E: kesiapan venue

Uji lintas perangkat dan aksesibilitas, kurasi data/aset, simulasi koneksi lambat, retensi, backup/restore, konfigurasi domain, QR cetak, uji display TV, serta runbook panitia.

Hasil: bukti pengujian dan persetujuan rilis. Tidak memberikan estimasi waktu tetap sebelum cakupan dan kredensial disetujui.

## 2. Struktur repositori usulan

```text
src/
  app/
    e/[slug]/
      page.tsx
      moments/page.tsx
      twibbon/page.tsx
      album/page.tsx
      display/page.tsx
    q/[publicEventId]/[action]/route.ts
    admin/
    api/
  components/
    invitation/
    uploads/
    twibbon/
    ui/
  server/
    auth/
    db/
    quota/
    drive/
    jobs/
    storage/
  lib/
    image/
    qr/
    validation/
  styles/
worker/
  src/
  Dockerfile
public/
  demo/
  florals/
  frames/
  audio/
  fonts/
db/
  migrations/
tests/
  unit/
  integration/
  e2e/
docs/
```

Folder `public/` hanya untuk aset yang boleh diakses publik, bukan foto tamu, token, atau hasil moderasi tertunda. Data demo menggunakan konfigurasi terpisah dari produksi, tanpa hardcode identitas nyata.

## 3. Lingkungan dan konfigurasi

Pisahkan development, staging, dan production: project database/Auth/Storage, folder Drive, domain, OAuth client, dan secret berbeda. Preview deployment tidak boleh memakai kredensial produksi atau menerima foto tamu acara nyata.

Contoh nama konfigurasi, bukan nilai rahasia:

| Variabel / fasilitas | Lokasi | Fungsi |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Web | Origin publik yang sudah divalidasi |
| `SUPABASE_URL` | Server C2 | Endpoint Auth; client UI hanya memanggil API same-origin |
| `SUPABASE_PUBLISHABLE_KEY` | Server C2 | Publishable key baru; tidak memakai service-role untuk login |
| `SUPABASE_SERVICE_ROLE_KEY` | Server / worker | Akses privileged, tidak diekspos client |
| `DATABASE_URL` | Server / worker | Koneksi pooler runtime yang sesuai |
| `DATABASE_MIGRATION_URL` | CI migrasi | Koneksi khusus migrasi, hak dibatasi |
| `GOOGLE_CLIENT_ID` | Server | Identitas aplikasi OAuth |
| `GOOGLE_CLIENT_SECRET` | Secret server | Secret OAuth |
| `GOOGLE_REDIRECT_URI` | Server | Callback allowlist per environment |
| `GOOGLE_SECRET_MANAGER_PROJECT_ID` | Server C2 | Project secret store; referensi per koneksi disimpan di database |
| `UPSTASH_REDIS_REST_URL/TOKEN` | Server | Rate limit |
| Provider login admin | Dashboard Auth / secret | Konfigurasi login pengelola dan MFA; email/SMTP hanya jika metode admin yang dipilih memerlukannya, bukan untuk tamu |
| Worker service account | Cloud IAM | Akses minimum menjalankan worker dan membaca secret |

Jangan menaruh nilai rahasia di dokumen, `.env.example`, log CI, atau commit. Nilai folder Drive disimpan per event di database, bukan diisi pengguna pada request upload. `.env.local` diabaikan git.

## 4. Checklist deployment

1. Buat akun layanan, pilih paket dan region, cek biaya minimum, batas storage/egress dan kebijakan akun. Jangan berasumsi free tier cukup untuk hari acara.
2. Terapkan migrasi dan RLS di staging. Uji sesi anonim milik dua browser berbeda, akses lintas event, dan policy yang menolak akses langsung client ke data privat; jangan hanya menguji happy path service role.
3. Konfigurasikan login dan MFA admin. Uji penerbitan cookie tamu tanpa login, atribut cookie, expiry, rotasi yang mempertahankan kuota, rate limit, serta Origin/CSRF. SMTP/deliverability hanya diuji bila dipakai untuk login admin.
4. Buat OAuth consent screen Google, scope minimum, callback per environment, dan koneksi akun penyelenggara.
5. Tinjau status testing/production aplikasi OAuth. Refresh token pada konfigurasi testing tertentu dapat berumur pendek; jangan mengandalkannya untuk hari acara. Ikuti persyaratan verifikasi dan kebijakan Google yang berlaku.
6. Buat bucket privat, batas ukuran, izin signed upload, dan larangan overwrite. Uji URL kedaluwarsa dan akses/upload milik sesi tamu lain.
7. Deploy worker container dengan decoder gambar yang didukung, limit CPU/memory/concurrency/timeout, serta akses rahasia minimum.
8. Konfigurasikan scheduler IAM, job lease, retry, dan cleanup; uji dua worker bersamaan.
9. Deploy web staging, jalankan suite end-to-end, periksa console, network, dan cache header.
10. Hubungkan domain produksi dan HTTPS. Pastikan CSP, CORS, cookies, Origin check, dan security header tidak merusak editor/audio.
11. Koneksikan Drive milik penyelenggara; verifikasi target folder, kepemilikan, storage, dan akses viewer dari akun non-admin.
12. Tetapkan periode upload, batas byte acara, retensi, kontak bantuan, dan pemberitahuan privasi.
13. Generate dua QR produksi setelah domain stabil, lalu uji scan hasil cetak.
14. Aktifkan alert dan lakukan simulasi acara sebelum QR disebarkan.

Tidak melakukan deploy berbayar, membuat akun, atau mengubah sharing folder menjadi publik tanpa izin pemilik.

## 5. Matriks pengujian

| Area | Skenario minimum | Bukti yang dicatat |
| --- | --- | --- |
| Kuota | 7 diterima, kedelapan ditolak; dua tab masing-masing meminta slot terakhir | Hasil transaksi dan total slot |
| Identitas anonim | cookie valid/hilang/kedaluwarsa, guest nonaktif, dua tab, browser/profil lain, rotasi token | Reload/rotasi valid mempertahankan kuota; browser baru dapat mendapat kuota baru sebagai batas yang disetujui |
| Idempotensi | retry reserve/finalize, key sama dengan payload berbeda | Satu hasil logis, konflik tepat |
| Expiry | token upload habis, cleanup dan finalize bersamaan, object terlambat muncul | Slot tidak bocor, orphan terhapus |
| File | MIME palsu, file terlalu besar, pixel bomb, animasi, HEIC, EXIF GPS | Penolakan dan metadata hasil tersanitasi |
| Moderasi | pending, approve, reject, hapus, akses lintas guest/event | Foto privat tidak bocor; slot sesuai kebijakan |
| Drive | revoked token, penuh, 429/5xx, timeout sesudah create | Retry/backoff dan rekonsiliasi duplikat |
| Worker | crash setelah upload Drive sebelum commit database; lease habis | Pemulihan tanpa hitungan ganda |
| Twibbon | portrait/landscape, foto besar, crop keyboard, ganti template, export | File PNG nyata, crop benar, sumber tetap lokal |
| Responsif | 320 sampai 3840 CSS px, landscape pendek, nama panjang | Screenshot, tidak ada overflow |
| Aksesibilitas | Tab/Shift+Tab, Enter/Space, Escape, zoom, reduced motion | Daftar kontrol dan hasilnya |
| Media | audio play ditolak, toggle off, asset gagal, canvas CORS | Fallback jujur, konten tetap berfungsi |
| QR | decode URL, cetak, iOS, Android, display | Dua fungsi berbeda, domain aktif |
| Privasi | anon request, signed URL habis, cache/CDN, Open Graph | Tidak ada data privat di respons publik |
| Operasional | backup/restore dan pemutusan koneksi Drive | Waktu dan prosedur pemulihan terukur |

Uji beban didasarkan pada jumlah tamu dan pola kedatangan yang disepakati. Tidak mengklaim kapasitas concurrency atau Lighthouse score sebelum pengukuran nyata.

## 6. Evidence gate sebelum rilis UI

Laporan pengujian harus mencatat hasil per elemen, tidak cukup “semua tombol berfungsi”. Contoh format yang akan diisi saat implementasi:

```text
Build: [perintah, versi runtime, hasil]
Buka undangan: [hasil, console]
Simpan jadwal: [file ICS terbuka, zona waktu benar]
Buka lokasi: [URL dan lokasi sesuai data acara]
Putar/matikan musik: [hasil dan fallback autoplay]
Pilih/hapus foto: [hasil dan kuota]
Kirim foto/retry: [status server dan Drive]
Pilih bingkai/crop/reset: [hasil]
Unduh foto: [file, dimensi, isi visual]
Kirim hasil twibbon: [kuota bersama]
Album/lightbox/pagination: [hasil dan otorisasi]
Dialog: [Escape dan pengembalian fokus]
Navigasi ponsel: [buka/tutup dan tujuan]
QR 1 / QR 2: [hasil scan dan halaman]
Display: [akses dan QR, pause bila slideshow tersedia]
```

Gate empat bagian: hard gate fungsi/kejujuran/aksesibilitas, alasan teknik visual, konsistensi ENERGY/RHYTHM/MOTION, dan ketahanan state/breakpoint. Gagal pada satu bagian berarti belum siap rilis. Pemeriksaan statis dokumen tidak menggantikan bukti runtime ini.

## 7. Observabilitas dan runbook acara

Pantau antrean tertua, kegagalan normalisasi, rasio error upload, penolakan kuota, kapasitas staging, status koneksi Drive, retry, dan worker heartbeat. Jangan mencatat isi foto, signed URL, token cookie tamu, credential admin, atau email lengkap pada log operasional.

Usulan alert: pekerjaan tertunda melebihi 5 menit, kegagalan beruntun, token Drive invalid, dan kapasitas mendekati batas yang disepakati. Ambang ini dikalibrasi di staging, bukan klaim SLA.

### Sebelum hari acara

- Pastikan QR benar dan dua fungsi berbeda.
- Pastikan scan menuju upload tanpa login dan kuota tetap sama setelah reload atau berpindah ke studio twibbon pada browser yang sama.
- Uji upload dari jaringan venue, termasuk sinyal lemah.
- Periksa Drive dan staging memiliki ruang cadangan.
- Siapkan admin moderator dan panitia bantuan bagi tamu yang cookie atau penyimpanan browsernya tidak tersedia.
- Siapkan instruksi menyimpan foto di ponsel jika jaringan mati. Tidak menjanjikan antrean browser bertahan setelah tab ditutup.

### Drive atau jaringan terganggu

1. Jika staging masih aman, terima foto sesuai kuota dan tampilkan bahwa sinkronisasi tertunda.
2. Jika kapasitas staging mendekati batas, tutup upload sementara dan tampilkan alasan.
3. Hubungkan ulang akun/benahi kapasitas, lalu jalankan retry idempoten.
4. Jangan menyuruh tamu upload ulang foto yang sudah diterima server.
5. Jangan membagikan akses editor atau token admin sebagai jalan pintas.

### Rollback dan pemulihan

Rollback web ke build stabil tanpa menghapus upload. Migrasi database memakai pendekatan expand/contract dan tetap kompatibel dengan worker versi sebelumnya selama transisi. Hentikan publikasi job jika ada bug, bukan menghapus antrean. Uji restore database dan media ke staging terpisah; jangan overwrite folder Drive produksi sebagai latihan.

## 8. Biaya dan tanggung jawab

Komponen biaya: domain, hosting web, database/Auth khusus admin, staging dan egress, worker/Scheduler, Redis, Google Drive storage, serta backup/monitoring. Nilainya dihitung setelah volume tamu dan paket layanan dipilih; tidak ada janji biaya nol.

Pemilik menyediakan akun Drive, domain, data acara, izin aset, kebijakan akses, kontak privasi, dan moderator. Implementasi menyediakan konfigurasi, kode, pengujian, dokumentasi dan panduan operasional. Persetujuan publikasi album tetap tanggung jawab penyelenggara.

## Keputusan sebelum implementasi

| Keputusan | Usulan awal | Konsekuensi |
| --- | --- | --- |
| Identitas demo | Data contoh yang ditandai | Nama/tanggal/venue asli bisa diganti kemudian |
| Tema | Ivory Botanical | Floral padat pada sampul, formulir tetap tenang |
| Batas 7 foto | Gabungan foto biasa + twibbon per browser/acara | Download twibbon tidak dibatasi |
| Identitas upload, disetujui | Tanpa login; sesi anonim dengan cookie dan kuota server | Browser lain/incognito/hapus cookie dapat mendapat kuota baru; tidak menjamin identitas perangkat fisik |
| Album langsung Drive | Terbatas atau siapa pun dengan tautan, dipilih pemilik | Akses mudah dengan tautan berarti tautan dapat diteruskan |
| Sebelum pilihan sharing disetujui | Drive dan album bersama privat; status unggahan sendiri tersedia melalui sesi cookie | Galeri siapa pun dengan tautan baru dibuka setelah persetujuan; cookie anonim bukan bukti kehadiran |
| Moderasi | Manual sebelum publikasi | Memerlukan moderator; album tidak selalu langsung terisi |
| Foto ditolak/dihapus | Tidak mengembalikan kuota | Mencegah siklus upload tanpa batas |
| Input | JPEG/PNG/WebP, 10 MiB/file | HEIC perlu konversi pada MVP |
| Musik | Instrumental orisinal | Tidak mengambil lagu komersial |
| Jadwal upload | Ditentukan pemilik | Perlu jam buka/tutup dan zona waktu venue |
| Retensi galeri | Usulan 90 hari | Harus ditampilkan dan disetujui sebelum produksi |
| Volume tamu | Belum diberikan | Anggaran storage dan uji beban belum final |

Demo visual dapat dimulai setelah arah disetujui tanpa kredensial Drive. Produksi tidak boleh dinyatakan siap sampai kebijakan akses, identitas, kapasitas, moderasi, privasi, dan integrasi nyata sudah disetujui serta diuji.

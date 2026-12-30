# Wed Cap Moment

Demo undangan pernikahan responsif bertema **Ivory Botanical**, dengan berbagi foto lokal dan studio twibbon.

## Jalankan

Memerlukan **Bun 1.4.4+**. Versi dependency dikunci di `bun.lock`; package manager ditetapkan pada `package.json`.

```bash
bun install
bun run dev
```

Untuk instalasi reproducible/CI, gunakan `bun install --frozen-lockfile`. Skrip dev/build/start dan tooling memakai flag `--bun` agar runtime-nya juga Bun, bukan hanya mengganti nama perintah package manager.

Nama konfigurasi tersedia di `.env.example`. Isi `.env` atau `.env.local` tanpa menimpa credential yang sudah ada; nilai `.env.local` mendapat prioritas. Jangan menyalin file contoh kosong di atas konfigurasi Google yang telah berfungsi.

Buka **http://localhost:3000**. Jika port berubah, sesuaikan `NEXT_PUBLIC_SITE_URL` di `.env.local` dan restart aplikasi agar QR menggunakan alamat yang benar.

Build produksi lokal:

```bash
bun run build
bun run start
```

## Yang sudah berfungsi

- Undangan contoh Alya & Raka, layout ponsel sampai ultrawide, dan halaman display QR untuk TV.
- Bunga SVG orisinal, animasi pembukaan, countdown, file kalender ICS, peta, dan galeri dengan lightbox.
- Musik instrumental orisinal “Garden Light”, diputar hanya setelah pengguna menekan kontrol musik.
- Pemilihan beberapa foto, pratinjau, validasi file, dan penyimpanan lokal di IndexedDB.
- Kuota demo 7 foto, gabungan foto biasa dan hasil twibbon, dengan transaksi untuk mencegah dua tab mengisi slot terakhir sekaligus.
- Kamera langsung di studio twibbon: izin video tanpa mikrofon, mode cermin, ganti kamera bila tersedia, ambil foto, tinjau/ambil ulang, lalu gunakan dalam bingkai. Kamera berhenti saat ditutup, setelah pengambilan foto, atau meninggalkan halaman.
- Tiga bingkai twibbon, geser/crop, slider zoom dan posisi, reset, serta ekspor **PNG 1080 × 1350**.
- Album lokal, unduhan foto, dan reset album/kuota khusus demo.
- Halaman Perlengkapan: pratinjau poster A4, kartu meja A6 landscape, dan layar TV 16:9.
- Pilihan dua QR atau satu fungsi saja, cetak/simpan PDF dengan ukuran kertas yang sesuai, serta fullscreen TV.
- Alamat QR dapat diubah untuk tes LAN pada halaman Perlengkapan; unduhan PNG/SVG mengikuti alamat tersebut.
- Dua QR PNG/SVG, endpoint unduhan, redirect fungsi terpisah, dan tampilan cetak dasar.
- Halaman privasi, kredit aset, 404, error boundary, serta fallback penyimpanan browser.
- Panel `/admin` dengan login Supabase, MFA/TOTP, membership acara, dan penyimpanan credential Drive melalui Secret Manager setelah layanan server dikonfigurasi. Ini tidak mengaktifkan transfer foto.

## Batas versi ini

**Foto dari UI demo tidak dikirim ke server atau Google Drive.** Foto tersebut hanya ada di browser yang digunakan. Menghapus data situs atau memakai perangkat lain akan menghasilkan album yang berbeda. Kuota lokal dapat direset dan bukan pengamanan produksi.

Login tamu tidak diperlukan menurut keputusan pemilik. Target produksi memakai cookie sesi anonim dengan kuota server per browser/acara, bukan Gmail atau fingerprint perangkat. Cookie hilang, incognito, atau browser lain bisa mendapat kuota baru. Fondasi PostgreSQL, API sesi anonim, dan reservasi kuota server sudah dibuat, tetapi belum dihubungkan ke UI demo. Kode panel admin/MFA dan credential Drive sudah tersedia, tetapi layanan akun nyata belum dikonfigurasi. Transfer file, moderasi, publikasi album Drive, backup media, dan deployment publik belum diimplementasikan. Jangan memakai demo sebagai arsip satu-satunya untuk foto acara.

Nama, tanggal, venue, serta foto pada undangan ditandai sebagai contoh. Foto Pexels berlisensi bukan public domain; lihat `/kredit` dan [catatan aset](docs/DEMO-STATUS.md#aset-dan-hak-penggunaan) untuk batas verifikasinya.

## Lingkungan lokal Docker

```bash
bun run local:up
bun run build
bun run local:app
```

Panel pengelola lokal: **http://127.0.0.1:3020/admin**. Supabase Auth/MFA, PostgreSQL, dan bucket privat berjalan di Docker, bukan akun cloud. Panduan akun development, keamanan credential, verifikasi dan stop tanpa menghapus volume: [LOCAL-STACK.md](docs/LOCAL-STACK.md). UI foto masih demo browser; storage tersedia belum berarti pipeline upload tamu aktif.

## Fondasi backend

API backend menyediakan sesi cookie HttpOnly, kuota gabungan tujuh foto/twibbon, reservasi metadata idempoten, pembatalan/expiry, RLS, dan rate limit database. Belum menerima file atau mengirim foto ke Drive. Tanpa konfigurasi database, API mengembalikan 503; UI demo tetap berfungsi lokal.

Untuk mencoba PostgreSQL sementara dan API pada port terpisah, tanpa akun cloud atau Docker daemon:

```bash
bun run build
bun run backend:sandbox --open-reservations
```

Buka API pada **http://127.0.0.1:3020**. UI di sana juga tetap demo; gunakan contoh request pada [panduan fondasi backend](docs/BACKEND-FOUNDATION.md). Data sandbox dihapus saat berhenti. Server pengguna di 3000 tidak dihentikan. Untuk database persisten, panduan tersebut menjelaskan `DATABASE_URL`, akun runtime/migrasi terpisah, dan HTTPS/TLS production. Jangan mengirim credential lewat chat.

```bash
bun run test:backend
```

Perintah ini membuild aplikasi dan menguji PostgreSQL asli, termasuk dua klien berebut slot terakhir dan kuota yang bertahan setelah proses web direstart. Tes tidak memakai database pengguna.

## Panel pengelola dan credential Drive

Buka `/admin`. Tanpa konfigurasi database/Auth, halaman menampilkan Login belum tersedia, bukan akun default atau login palsu. Setelah layanan dikonfigurasi, hanya pengelola terdaftar dengan MFA yang dapat mengelola koneksi acara.

[Pengaturan admin dan Secret Manager](docs/ADMIN-DRIVE.md) menjelaskan variabel server, migrasi, penugasan akun dengan `admin:grant`, OAuth offline, pemutusan koneksi, dan `admin:cleanup`. Token Google disimpan di Secret Manager, database hanya menyimpan referensi. Jangan meminta tamu login atau menyalin refresh token ke `.env`.

Status Izin Drive tersimpan tidak berarti foto sudah diunggah. Pipeline media belum tersedia. Lihat [bukti pengujian dan gate panel](docs/ADMIN-DRIVE-GATE.md); provider cloud pada tes masih fixture.

## Uji koneksi Google Drive lokal

Setelah menyiapkan OAuth Client web dan variabel `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, serta `GOOGLE_REDIRECT_URI` di `.env`/`.env.local`:

```bash
bun run drive:check
```

Buka tautan sekali pakai yang tercetak di terminal, lalu login langsung di Google dan berikan persetujuan memakai akun Test user. Alat memakai callback lokal yang sudah didaftarkan, sehingga dev server tidak boleh memakai port yang sama saat tes berlangsung. Token hanya di memori; alat hanya membaca metadata kuota Drive, tanpa membuat file/folder atau mengubah sharing. Tidak membutuhkan database atau VPS.

Hasil `DRIVE_CHECK_OK` berarti uji OAuth/Drive berhasil, **bukan** upload atau koneksi produksi sudah aktif. Panduan dan troubleshooting: [uji Google Drive lokal](docs/GOOGLE-DRIVE-CHECK.md). Jangan membagikan secret, token, atau URL callback mentah.

## Halaman

| Fungsi | Rute |
| --- | --- |
| Undangan | `/` atau `/e/alya-raka` |
| Berbagi momen | `/e/alya-raka/moments` |
| Studio twibbon | `/e/alya-raka/twibbon` |
| Album lokal | `/e/alya-raka/album` |
| Perlengkapan: poster, kartu meja, TV | `/e/alya-raka/kit` |
| Dua QR / display TV sederhana | `/e/alya-raka/display` |
| Panel pengelola | `/admin` |
| Privasi | `/privasi` |
| Kredit aset | `/kredit` |

Data acara demo ada di `src/lib/event.ts`. Teks pada undangan dan teks ekspor canvas masih menggunakan data demo eksplisit; mengganti acara membutuhkan pembaruan konten terkait, bukan hanya mengganti slug.

## Kamera twibbon

Buka `/e/alya-raka/twibbon`, tekan **Buka kamera**, izinkan akses, lalu **Ambil foto**. Pilih **Gunakan foto** untuk memasukkan hasil ke editor, atau **Ambil ulang**. Pengambilan foto dan download tidak memakai kuota album; kuota hanya terpakai jika hasil disimpan ke album demo.

Kamera hanya diminta setelah tombol ditekan, tidak otomatis saat membuka halaman. Browser memerlukan **HTTPS atau localhost**. IP LAN dengan HTTP dapat dipakai untuk mencoba undangan, QR, dan galeri, tetapi bukan kamera langsung. Untuk mencoba dari HP, gunakan origin HTTPS yang dipercaya browser. Pilihan galeri tetap tersedia saat kamera tidak didukung atau izin ditolak. Tidak merekam video/audio, tidak mengirim stream, dan tidak memakai identitas kamera untuk melacak pengunjung.

## Dua QR

Untuk mencoba UI, buka **`/e/alya-raka/kit`**. Pilih Poster A4 atau Kartu meja A6, lalu tekan Cetak. Pilih **Simpan sebagai PDF** pada dialog browser jika belum ingin menggunakan printer. Mode Layar TV menyediakan tombol fullscreen. Menu Perlengkapan dan tautan Cetak QR acara pada footer menuju halaman ini.

Alamat pada halaman Perlengkapan dapat diubah ke IP LAN komputer, misalnya `http://192.168.1.10:3000`. Tombol **Gunakan alamat browser** memakai alamat tempat halaman sedang dibuka. Perubahan ini hanya untuk pratinjau dan unduhan di halaman tersebut; tidak mengubah environment, file QR statis, domain, atau konfigurasi server. Setelah reload, alamat kembali mengikuti konfigurasi aplikasi.

Panduan pengujian manual: [UI test guide](docs/UI-TEST-GUIDE.md).

File awal ada di `public/qr/moments.png`, `public/qr/twibbon.png`, dan versi SVG masing-masing. **Saat ini QR menuju localhost, bukan QR siap dibagikan kepada tamu.** Halaman display menampilkan peringatan yang sama.

Setelah domain tersedia:

```bash
bun run qr https://domain-undangan-anda.id
```

Atur juga `NEXT_PUBLIC_SITE_URL` ke origin yang sama, lalu build dan deploy ulang. Script QR tidak mengubah konfigurasi aplikasi atau melakukan deployment. Uji scan pada perangkat nyata dan hasil cetak sebelum distribusi. Untuk pengujian satu Wi-Fi, origin boleh berupa IP LAN komputer yang dapat dijangkau ponsel; port/firewall harus mengizinkan koneksi.

## Pengujian

```bash
bun run typecheck
bun run lint
bun run test
bun run build
bun run test:backend
bun run test:drive
bun run test:admin
bunx --bun playwright install chromium firefox webkit
bun run test:e2e
bun run test:responsive
bun run test:drive:browser
bun run test:admin:browser
bun audit
```

Gunakan `bun run test` untuk menjalankan Vitest yang sudah dikonfigurasi, bukan `bun test` yang memilih test runner bawaan Bun. Playwright menjalankan server melalui `bun run start` dan memakai production build pada port 3000 secara default. Jika port 3000 sedang dipakai, jalankan `PLAYWRIGHT_PORT=3010 bun run test:e2e` agar pengujian memakai port terpisah. Suite `test:responsive` memeriksa seluruh halaman di Chromium, Firefox, dan WebKit pada lebar 280–5120 CSS px, landscape pendek, serta teks 200% sampai lebar 240 px. Gunakan `PLAYWRIGHT_PORT=3010 bun run test:responsive` jika dev server masih aktif di 3000. Test kamera menggunakan kamera virtual Chromium, bukan kamera fisik pengguna. Gunakan database browser test yang terisolasi otomatis; tidak ada kredensial Drive yang diperlukan. Laporan HTML di `playwright-report/` dan trace kegagalan di `test-results/` tidak disimpan ke git.

Hasil dan bukti interaksi: [status demo dan delivery gate](docs/DEMO-STATUS.md) serta [laporan UI perlengkapan acara](docs/EVENT-KIT-UI.md), [laporan kamera](docs/CAMERA-UI.md), dan [audit responsivitas lintas browser](docs/RESPONSIVE-UI.md).

## Aset orisinal

- Bouquet: `public/florals/bouquet.svg`.
- Template canvas: `src/lib/twibbon.ts`.
- Musik: `public/audio/garden-light.m4a`.
- Sumber musik: `scripts/create-original-audio.py`, menghasilkan WAV. Versi M4A dikonversi di macOS menggunakan:

```bash
python3 scripts/create-original-audio.py
afconvert public/audio/garden-light.wav public/audio/garden-light.m4a -f m4af -d aac@44100 -b 96000
```

Tidak ada rekaman lagu pihak lain yang digunakan. Font WOFF2 di-host lokal dan file lisensinya ada di `public/fonts/`.

## Dokumen perencanaan

- [PRD](docs/PRD.md)
- [Arsitektur](docs/ARCHITECTURE.md)
- [Design system](docs/DESIGN-SYSTEM.md)
- [Aset dan QR](docs/ASSETS-AND-QR.md)
- [Implementasi dan deployment](docs/IMPLEMENTATION.md)

Langkah berikutnya: konfigurasi database/role, Auth/MFA, Secret Manager dan origin HTTPS staging, private staging dan normalisasi server, integrasi UI dengan sesi/reservasi, moderasi, lalu publikasi Google Drive. Fondasi sesi dan kuota tersedia sebagai API, belum sebagai pengganti alur simpan demo. Kebijakan akses album tetap perlu disetujui terpisah. Jangan mengirim secret melalui source code atau chat.

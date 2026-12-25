# Wed Cap Moment

Demo undangan pernikahan responsif bertema **Ivory Botanical**, dengan berbagi foto lokal dan studio twibbon.

## Jalankan

Memerlukan Node.js 22.12+ dan npm. Versi dependency yang digunakan dikunci di `package-lock.json`.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Buka **http://localhost:3000**. Jika port berubah, sesuaikan `NEXT_PUBLIC_SITE_URL` di `.env.local` dan restart aplikasi agar QR menggunakan alamat yang benar.

Build produksi lokal:

```bash
npm run build
npm run start
```

## Yang sudah berfungsi

- Undangan contoh Alya & Raka, layout ponsel sampai ultrawide, dan halaman display QR untuk TV.
- Bunga SVG orisinal, animasi pembukaan, countdown, file kalender ICS, peta, dan galeri dengan lightbox.
- Musik instrumental orisinal “Garden Light”, diputar hanya setelah pengguna menekan kontrol musik.
- Pemilihan beberapa foto, pratinjau, validasi file, dan penyimpanan lokal di IndexedDB.
- Kuota demo 7 foto, gabungan foto biasa dan hasil twibbon, dengan transaksi untuk mencegah dua tab mengisi slot terakhir sekaligus.
- Tiga bingkai twibbon, geser/crop, slider zoom dan posisi, reset, serta ekspor **PNG 1080 × 1350**.
- Album lokal, unduhan foto, dan reset album/kuota khusus demo.
- Dua QR PNG/SVG, endpoint unduhan, redirect fungsi terpisah, dan tampilan cetak.
- Halaman privasi, kredit aset, 404, error boundary, serta fallback penyimpanan browser.

## Batas versi ini

**Foto tidak dikirim ke server atau Google Drive.** Data hanya ada di browser yang digunakan. Menghapus data situs atau memakai perangkat lain akan menghasilkan album yang berbeda. Kuota lokal dapat direset dan bukan pengamanan produksi.

Belum ada login tamu, database server, moderasi, integrasi Google Drive, backup media, atau deployment publik. Kebutuhan produksi tetap mengikuti PRD dan arsitektur. Jangan memakai demo sebagai arsip satu-satunya untuk foto acara.

Nama, tanggal, venue, serta foto pada undangan ditandai sebagai contoh. Foto Pexels berlisensi bukan public domain; lihat `/kredit` dan [catatan aset](docs/DEMO-STATUS.md#aset-dan-hak-penggunaan) untuk batas verifikasinya.

## Halaman

| Fungsi | Rute |
| --- | --- |
| Undangan | `/` atau `/e/alya-raka` |
| Berbagi momen | `/e/alya-raka/moments` |
| Studio twibbon | `/e/alya-raka/twibbon` |
| Album lokal | `/e/alya-raka/album` |
| Dua QR / display TV | `/e/alya-raka/display` |
| Privasi | `/privasi` |
| Kredit aset | `/kredit` |

Data acara demo ada di `src/lib/event.ts`. Teks pada undangan dan teks ekspor canvas masih menggunakan data demo eksplisit; mengganti acara membutuhkan pembaruan konten terkait, bukan hanya mengganti slug.

## Dua QR

File awal ada di `public/qr/moments.png`, `public/qr/twibbon.png`, dan versi SVG masing-masing. **Saat ini QR menuju localhost, bukan QR siap dibagikan kepada tamu.** Halaman display menampilkan peringatan yang sama.

Setelah domain tersedia:

```bash
npm run qr -- https://domain-undangan-anda.id
```

Atur juga `NEXT_PUBLIC_SITE_URL` ke origin yang sama, lalu build dan deploy ulang. Script QR tidak mengubah konfigurasi aplikasi atau melakukan deployment. Uji scan pada perangkat nyata dan hasil cetak sebelum distribusi. Untuk pengujian satu Wi-Fi, origin boleh berupa IP LAN komputer yang dapat dijangkau ponsel; port/firewall harus mengizinkan koneksi.

## Pengujian

```bash
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
```

Playwright memakai production build pada port 3000. Gunakan database browser test yang terisolasi otomatis; tidak ada kredensial Drive yang diperlukan. Laporan HTML di `playwright-report/` dan trace kegagalan di `test-results/` tidak disimpan ke git.

Hasil dan bukti interaksi: [status demo dan delivery gate](docs/DEMO-STATUS.md).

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

Langkah produksi berikutnya: persetujuan kebijakan identitas/album, penyediaan akun layanan melalui environment/secret manager, lalu implementasi autentikasi, kuota server, normalisasi, moderasi, dan sinkronisasi Google Drive. Jangan mengirim secret melalui source code atau chat.

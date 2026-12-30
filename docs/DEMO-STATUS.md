# Status demo dan bukti pengujian

## Cakupan yang diserahkan

**Demo lokal fungsional, bukan MVP produksi.** Implementasi Next.js/React sudah dapat dibuild dan dijalankan. Foto disimpan di IndexedDB browser, bukan database server atau Google Drive. Kode login/MFA admin dan penyimpanan credential Drive C2 tersedia, tetapi akun/layanan nyata belum dikonfigurasi. Publikasi foto bersama lintas perangkat dan deployment publik belum selesai. Fondasi API database/sesi anonim dan reservasi kuota server sudah tersedia, tetapi UI belum menggunakannya dan transfer file belum aktif.

Tema mengikuti Ivory Botanical dengan ENERGY 3 / RHYTHM 3 / MOTION 2. Ornamen dan musik dibuat orisinal. Data pasangan, tanggal, venue, dan foto ditandai sebagai demo.

## Perubahan kebijakan tamu

Pemilik menyetujui alur tanpa login tamu. PRD, arsitektur, rencana implementasi, design system, README, serta copy demo/privasi sudah disesuaikan. Target produksi adalah kuota server 7 foto per browser/acara melalui cookie sesi anonim, bukan Gmail atau fingerprint hardware. Menghapus cookie, memakai incognito, atau browser lain dapat memperoleh identitas baru.

Pada penyesuaian kebijakan awal, perubahan hanya menyelaraskan spesifikasi dan copy; endpoint sesi, cookie server, serta integrasi Drive saat itu belum dibuat. Perkembangan fondasi C1 dicatat pada bagian backend di bawah. Demo tetap menyimpan foto dan kuota di IndexedDB.

Pada pembaruan kebijakan tamu sebelumnya, scoped gate: PASS R-02/R-16/R-36/R-38, copy tanpa klaim deteksi perangkat fisik atau fitur server yang belum aktif; PASS R-03/R-25/R-35, build/lint/typecheck, 8 unit test, dan 22 tes browser dijalankan ulang, termasuk reflow dan axe. Blok visual, motion, dan perilaku kontrol tidak diubah; pemeriksaannya tetap mengacu pada gate demo di bawah.

## Perlengkapan acara

UI poster A4, kartu meja A6, dan TV 16:9 sudah tersedia pada `/e/alya-raka/kit`. Format, pilihan QR, alamat LAN/HTTPS, unduhan PNG/SVG, cetak/PDF, dan fullscreen berfungsi untuk demo. Lihat [laporan UI perlengkapan](EVENT-KIT-UI.md) untuk hasil uji dan delivery gate, serta [panduan mencoba](UI-TEST-GUIDE.md) untuk cara menjalankan.

## Runner Bun

Package manager dan runtime proyek sekarang menggunakan **Bun 1.4.4**. Resolusi dependency dimigrasikan ke `bun.lock`, lockfile lama diganti, skrip CLI memakai `--bun`, dan server Playwright dijalankan dengan `bun run start`. Instalasi frozen lockfile, typecheck, lint, 21 unit test, build produksi, dan 28 tes browser dijalankan ulang melalui Bun. Tidak ada perubahan UI atau backend dalam migrasi runner ini.

## Kamera twibbon

Tombol Buka kamera sudah tersedia: izin video tanpa mikrofon, live view 4:5, mode cermin, ganti sumber bila tersedia, capture, review, ambil ulang, dan penggunaan foto dalam editor. Ada pesan HTTPS/izin/perangkat serta alternatif galeri. Kamera dilepas setelah capture/close/navigasi/halaman tersembunyi; izin terlambat ditangani tanpa membuka ulang kamera. Pengambilan foto tidak memakai kuota album.

Hasil uji dan scoped gate ada di [laporan kamera](CAMERA-UI.md). Pengujian kamera menggunakan perangkat virtual, bukan kamera fisik pengguna. Kamera nyata pada HP masih memerlukan HTTPS dan pemeriksaan perangkat sebelum rilis.

## Responsivitas lintas browser

Audit seluruh halaman diperluas ke Chromium, Firefox, dan WebKit. Reflow diperbaiki untuk layar sangat sempit, landscape pendek, ultrawide/4K, dan teks 200%. Header dan bagian undangan mengikuti ruang konten, nama pengantin tidak terpecah, label bingkai membungkus, baris foto pilihan dapat bertumpuk, lightbox tidak meluber, dan isi pratinjau cetak tetap berada dalam bidang kertas.

Pengujian juga menemukan penolakan penyimpanan Blob oleh IndexedDB WebKit. Foto baru sekarang disimpan sebagai ArrayBuffer beserta MIME type, lalu dikembalikan menjadi Blob saat dibaca. Foto Blob lama tetap terbaca, nama database tidak diganti, dan kuota tujuh foto tetap diperiksa dalam satu transaksi. Tidak ada perubahan menjadi upload server/Drive.

Cakupan, alasan perubahan, bukti interaksi, dan scoped gate terbaru ada di [laporan responsivitas](RESPONSIVE-UI.md).

## Fondasi backend C1

Schema PostgreSQL/Drizzle dan delapan tabel privat dengan RLS sudah tersedia, berikut sesi cookie HttpOnly, kuota gabungan tujuh foto/twibbon, reservasi metadata idempoten, cancel/expiry/cleanup, kapasitas acara dan rate limit database. Migrasi dan akun runtime dipisahkan; runtime privileged ditolak oleh API. Tanpa konfigurasi, API gagal tertutup dengan 503, bukan fallback kuota palsu.

Pengujian menggunakan PostgreSQL asli sementara dan proses Next.js terpisah. **46 integration test lulus**, termasuk dua pool/klien HTTP yang berebut slot terakhir, isolasi pemilik/event, constraint, cookie/Origin, dan kuota setelah restart proses web. Sandbox opsional tersedia pada port 3020 tanpa menghentikan dev server 3000. Lihat [panduan fondasi backend](BACKEND-FOUNDATION.md).

Tahap ini tidak menghubungkan UI demo ke server, menerima file foto, atau menyambungkan Drive. PostgreSQL/Supabase persisten, staging media, worker, konfigurasi layanan admin nyata, moderasi, serta deployment masih perlu disiapkan.

## Alat uji OAuth Google Drive lokal

`bun run drive:check` menyediakan listener loopback sekali pakai dan memakai library resmi Google dengan PKCE, state, serta cookie pengikat browser. Pengguna memberi persetujuan langsung di Google, lalu alat menguji audience/scope dan GET metadata kuota. Token hanya dipakai dalam memori; tidak ada file/folder/sharing yang diubah. Callback hanya dilayani alat lokal selama berjalan, bukan route admin produksi.

42 tes konfigurasi/protokol/SDK dengan Google mock dan tiga tes browser fixture lulus. Preflight memakai konfigurasi lokal berhasil menuju login Google; pemilik kemudian mengonfirmasi `DRIVE_CHECK_OK` setelah persetujuan dan pembacaan Drive nyata berhasil. Uji ini tidak mengaktifkan transfer media, penyimpanan token permanen, atau `driveConnected` pada API aplikasi. Lihat [panduan uji Drive](GOOGLE-DRIVE-CHECK.md).

## Admin dan credential Drive C2

Panel `/admin` menyediakan login Supabase server-only, penyiapan/verifikasi TOTP, akses berdasarkan membership acara, OAuth offline dengan state/PKCE terikat sesi, dan credential Google melalui Secret Manager. Database hanya menyimpan referensi. Mutasi memeriksa Origin, MFA dan owner; callback diklaim sekali. Reconnect gagal tidak sengaja menghapus koneksi lama; disconnect menonaktifkan state dan cleanup CLI merekonsiliasi secret nonaktif.

Empat tabel baru menambah total menjadi dua belas RLS paksa. Runtime tidak boleh memberi membership kepada dirinya sendiri atau mengedit audit. Pengujian memakai PostgreSQL/proses Next.js asli, protokol Supabase fixture dan Google/Secret Manager mock. Belum ada akun cloud baru, token permanen nyata, folder/sharing Drive atau upload media yang dibuat. UI tamu tetap lokal. Panduan aktivasi dan batasnya: [admin/Drive](ADMIN-DRIVE.md), [gate serta click-through](ADMIN-DRIVE-GATE.md).

## Hasil perintah

Total suite terakhir: **348 tes lulus** (29 unit demo, 42 alat Drive lokal, 30 unit admin, 74 integrasi backend, 41 e2e, 90 responsivitas, 3 browser alat Drive, 39 browser admin). Provider Auth/Google/Secret Manager pada suite admin adalah fixture, bukan bukti aktivasi akun produksi.

| Pemeriksaan | Hasil tercatat |
| --- | --- |
| `bun run typecheck` | PASS, tidak ada error TypeScript |
| `bun run lint` | PASS, tidak ada temuan ESLint |
| `bun run test` | PASS, 29 unit test |
| `bun run test:backend` | PASS, 74 integration test: 46 C1 dan 28 admin C2, PostgreSQL/HTTP asli dengan provider fixture |
| `bun run test:drive` | PASS, 42 tes alat OAuth lokal dengan provider fixture |
| `bun run test:drive:browser` | PASS, 3 tes browser dengan halaman Google fixture |
| `bun run test:admin` | PASS, 30 tes provider/config admin |
| `bun run test:admin:browser` | PASS, 39 tes UI admin dengan API/Google fixture |
| `bun run build` | PASS, optimized production build Next.js |
| `bun run test:e2e` | PASS, 41 test Playwright Chromium |
| `bun run test:responsive` | PASS, 90 test: masing-masing 30 pada Chromium, Firefox, dan WebKit |
| `bun audit` | 0 vulnerability yang dilaporkan pada dependency terkunci saat pemeriksaan |
| Console browser | Tidak ada console error atau page error pada inspeksi lima layar utama |
| Axe desktop | Tidak ada pelanggaran otomatis pada 7 halaman yang diperiksa |
| Axe mobile | Tidak ada pelanggaran otomatis pada 5 halaman utama, viewport 390 px |

Ini bukan sertifikasi WCAG, audit keamanan independen, atau jaminan bahwa dependency tidak mempunyai kerentanan yang belum diketahui. Engine WebKit dan Firefox sudah diuji otomatis; Safari/iOS dan Android fisik, browser TV nyata, serta cetak QR fisik belum diuji. Lighthouse dan Core Web Vitals lapangan belum diukur.

Test dan konfigurasi: `tests/unit/core.test.ts`, `tests/unit/event-kit.test.ts`, `tests/e2e/demo.spec.ts`, `tests/e2e/event-kit.spec.ts`, `tests/e2e/fallback.spec.ts`, `tests/unit/camera.test.ts`, `tests/e2e/camera.spec.ts`, `tests/responsive/layout.spec.ts`, `playwright.config.ts`, `playwright.responsive.config.ts`.

## Catatan interaksi yang diuji

| Elemen/alur | Bukti perilaku |
| --- | --- |
| Buka undangan | Anchor berpindah ke `#pasangan`, state pembukaan berubah |
| Musik | Play memulai audio lokal dan waktu playback bertambah; pause menghentikan audio |
| Kalender | Endpoint menghasilkan ICS dengan waktu 03.00 UTC, setara 10.00 WIB |
| Peta | Tujuan link diperiksa menuju query Google Maps untuk lokasi demo; tidak mengklaim acara nyata |
| Galeri | Foto dibuka dalam dialog, next/previous mengubah foto, close dan Escape menutup dialog |
| Fokus dialog | Setelah Escape, fokus kembali ke tombol foto pemicu |
| Pemilih foto | Beberapa file bisa dipilih, preview tampil, hapus pilihan mengurangi daftar sebelum simpan |
| Consent | Simpan hanya aktif setelah ada pilihan dan persetujuan |
| Simpan foto | Binary yang diperkecil tersimpan lokal; reload mempertahankan hitungan dan album |
| Privasi upload | Alur simpan foto dan twibbon diuji tanpa POST/PUT/PATCH pengiriman sumber foto |
| File tidak valid | HEIC ditolak dengan pesan konversi; file teks berakhiran JPG ditolak tanpa mengurangi kuota |
| Kuota bersama | Satu twibbon ditambah enam foto biasa memenuhi 7 slot; pilihan kedelapan ditolak |
| Dua tab | Dua commit untuk satu slot terakhir menghasilkan satu sukses dan satu error, total tetap 7 |
| Album lokal | Foto tersimpan muncul, lightbox terbuka, unduhan JPEG menghasilkan file nyata |
| Reset demo | Cancel tidak menghapus; konfirmasi menghapus album dan mengembalikan kuota |
| Tab album | Pilihan foto contoh menampilkan empat foto; tab momen kembali ke album lokal |
| Template twibbon | Ketiga radio dapat dipilih, termasuk melalui ArrowRight pada keyboard |
| Crop | Slider zoom/horizontal/vertikal mengubah state; drag pada preview juga mengubah posisi |
| Reset crop | Reset mengembalikan zoom dan posisi; reset kedua saat posisi sudah awal tidak membuat ekspor macet |
| Ekspor | Ketiga bingkai menghasilkan PNG dengan metadata 1080 × 1350 dan isi gambar nyata |
| Download saat kuota habis | Tetap aktif; hanya simpan album yang dinonaktifkan |
| Navigasi ponsel | Menu membuka/menutup; tujuan studio benar-benar dapat dibuka |
| QR PNG | Didekode dengan jsQR, kedua URL cocok dengan acara dan fungsi yang berbeda |
| QR SVG | Endpoint mengembalikan SVG; format unduhan tersedia pada UI |
| Redirect QR | QR momen menuju halaman momen, QR twibbon menuju studio; action tak dikenal 404 |
| Tombol cetak | Handler memanggil `window.print`; dialog/cetak fisik tidak diuji otomatis |
| Origin lokal | Halaman QR memperingatkan bahwa localhost tidak dapat digunakan dari ponsel lain |
| Error storage | IndexedDB yang tidak tersedia menghasilkan pesan dan retry, bukan keberhasilan palsu |
| Skip link | Tab pertama mencapai link lompat ke konten dan Enter menuju `#main` |
| Reduced motion | Animasi hero nonaktif ketika preferensi reduce dipilih |

## Responsivitas yang diperiksa

Matriks terbaru mencakup sembilan rute pada **16 viewport 280–5120 CSS px**, enam ukuran pada text resize **200% termasuk 240 px**, serta interaksi pada 280/320/390 px. Ketiganya dijalankan pada Chromium, Firefox, dan WebKit. Detail viewport, pemeriksaan batas breakpoint, serta batas perangkat fisik dicatat dalam [laporan responsivitas](RESPONSIVE-UI.md). Bagian berikut merekam cakupan awal sebelum perluasan tersebut.

Kelima halaman utama diuji tanpa overflow horizontal pada lebar **320, 390, 640, 768, 1024, 1440, 1920, 2560, dan 3840 CSS px**. Landscape pendek diuji pada 844 × 390. Mode display juga diuji muat dalam satu layar 1920 × 1080 tanpa scroll vertikal; header/footer umum disembunyikan pada mode layar lebar agar QR menjadi fokus.

Teks diperbesar melalui `html { font-size: 200% }` pada lebar 320, 390, dan 640 untuk kelima halaman utama. Ini menguji pembesaran teks dan reflow, bukan menggantikan seluruh perilaku browser zoom atau keyboard virtual perangkat nyata.

Perbaikan yang ditemukan saat pengujian sudah diterapkan: kontras pesan canvas, penerimaan klik radio frame, state reset crop, disabled state tombol, reflow header dan countdown ketika teks diperbesar, serta safe area teks pada ekspor twibbon.

## Delivery gate

**PASS untuk cakupan demo yang dinyatakan di atas.** Fitur produksi yang belum ada tidak ditampilkan seolah-olah aktif. Status berikut menggabungkan bukti otomatis dan pemeriksaan source; tidak memperluas hasil menjadi klaim siap produksi.

### 1. Hard gate

| Aturan | Status dan bukti |
| --- | --- |
| R-02 | PASS, copy aplikasi dan dokumentasi baru diperiksa tanpa em dash |
| R-03 | PASS, reflow sembilan lebar, landscape, dan text resize diuji; kontrol utama minimal 44 px |
| R-17 | PASS, angka kuota berasal dari IndexedDB, countdown dari tanggal contoh yang ditandai; tidak ada angka pelanggan palsu |
| R-18 | PASS, tidak ada testimonial atau identitas pelanggan buatan |
| R-23 | PASS, tema bunga, foto demo, musik, dan twibbon merupakan bagian permintaan; identitas contoh diberi label |
| R-24 | PASS, navigasi hanya ke rute yang diimplementasikan, rute acara asing menghasilkan 404 |
| R-25 | PASS, token utama dihitung dan axe desktop/mobile tidak menemukan pelanggaran kontras; caption foto memakai bidang hijau solid |
| R-26 | PASS, kontrol melakukan scroll, navigasi, pengolahan file, penyimpanan lokal, download, dialog, audio, atau cetak nyata sesuai label |
| R-27 | PASS, album/kuota punya loading dan error; album kosong punya tindakan relevan; storage fault diuji |
| R-28 | PASS, tidak ada FAQ generik |
| R-32 | PASS, skip link, radio keyboard, Escape dan return focus diuji; outline fokus tersedia |
| R-33 | PASS, implementasi langsung di file source; script hanya membuat aset audio dan QR, bukan mem-patch CSS |
| R-34 | PASS, satu tema terang dengan alasan identitas; tidak ada toggle tema yang setengah berfungsi |
| R-35 | PASS, production build dijalankan dan bukti tindakan utama dicatat pada tabel interaksi |
| R-36 | PASS, tidak mengklaim Drive aktif, deployment selesai, sertifikasi aksesibilitas, atau performa yang tidak diukur |
| R-37 | PASS, arah dari brief dan design system dibaca sebelum implementasi |
| R-38 | PASS, nama/tanggal/lokasi/foto ditandai demo; sumber aset dan batas verifikasi dinyatakan |
| R-39 | PASS, button/anchor native, label field, alt gambar, cursor, focus, state, dan reduced motion diimplementasikan |
| R-40 | PASS, media berukuran, hero HTML image prioritas tinggi, font lokal WOFF2, audio preload none, tidak ada script pihak ketiga render-blocking |

### 2. Purpose gate

| Aturan | Status dan alasan |
| --- | --- |
| R-01 | PASS, warna mengikuti kertas ivory dan botanical; gradient hanya memberi volume ilustrasi bunga dan lapisan foto |
| R-04 | PASS, ikon custom kamera/kalender/pin/download menunjukkan tugas; bunga mengulang motif undangan |
| R-06 | PASS, serif untuk karakter undangan, Source Sans 3 untuk informasi dan kontrol |
| R-07 | PASS, tidak memakai grid dekoratif atau pola teknis yang tidak relevan |
| R-08 | PASS, panah hanya pada navigasi lanjutan dan petunjuk scroll, bukan semua tombol |
| R-09 | PASS, label demo mengomunikasikan status produk yang nyata, bukan badge marketing |
| R-10 | PASS, tidak menggunakan glassmorphism |
| R-12 | PASS, bayangan hanya menandai dialog, kontrol audio mengambang, dan bidang preview |
| R-13 | PASS, tidak menggunakan glow |
| R-14 | PASS, informasi acara mengikuti waktu/tugas, bukan kumpulan kartu fitur seragam |
| R-19 | PASS, pembukaan dan entrance terbatas durasi; tidak ada animasi dekoratif loop; reduced motion diuji |
| R-22 | PASS, bouquet orisinal berhubungan langsung dengan brief floral dan dipakai kembali pada frame |

### 3. Liveliness

| Pemeriksaan | Status dan bukti |
| --- | --- |
| Dial eksplisit | PASS, ENERGY 3 / RHYTHM 3 / MOTION 2 |
| Konsistensi | PASS, sampul floral padat, konten editorial bervariasi, form tenang, motion terbatas |
| Focal point | PASS, nama pasangan pada sampul, foto pada studio, pilihan file pada uploader |
| Whitespace struktural | PASS, jarak berubah antara narasi, jadwal, galeri, dan formulir |
| Aksen disengaja | PASS, emas kusam untuk penanda tipografis dan garis bingkai |
| Motif identitas | PASS, bouquet diagonal, bentuk gerbang, dan pasangan serif/sans |
| Design read | PASS, dinyatakan sebelum pengerjaan dan dicatat di design system |

### 4. Craftsmanship dan quality locks

| Aturan | Status dan bukti |
| --- | --- |
| C-1 | PASS, alasan visual utama dicatat pada design system dan purpose gate |
| C-2 | PASS, tidak ada tombol upload Drive palsu; label simpan menyebut demo browser |
| C-3 | PASS, bagian halaman mengikuti undangan, jadwal, galeri, dan kontribusi tamu |
| C-4 | PASS dalam Chromium yang diuji, state/error/reflow/keyboard tercakup; perangkat lain tetap membutuhkan uji produksi |
| C-5 | PASS, klaim pengujian mengacu pada hasil perintah; limitasi aset/integrasi diungkapkan |
| R-05 | PASS, komposisi sampul, narasi, jadwal, galeri, dan formulir berbeda sesuai konten |
| R-11 | PASS, tombol persegi ringan, panel sederhana, foto gerbang; tidak semua elemen berbentuk pill |
| R-15 | PASS, CTA spesifik seperti “Pilih foto”, “Unduh foto PNG”, dan “Simpan ke album demo” |
| R-16 | PASS, tidak memakai buzzword marketing untuk menggantikan penjelasan fungsi |
| R-20 | PASS, motif botanical, layout editorial, dan monogram membuat demo mengikuti identitas yang dipilih |
| R-21 | PASS, tema terang dipilih untuk konsep kertas dan pembacaan foto |
| R-29 | PASS, hijau/rose sebagai inti, emas sebagai aksen, ivory/putih netral |
| R-30 | PASS, bukan rekonstruksi situs atau template milik produk lain |
| R-31 | PASS, alasan warna/layout/tipografi/spacing/kartu/ornamen tersedia pada design system |

## Aset dan hak penggunaan

| Aset | Sumber / status |
| --- | --- |
| Bouquet botanical | SVG orisinal di `public/florals/bouquet.svg` |
| Tiga twibbon | Komposisi canvas orisinal, menggunakan bouquet yang sama |
| Garden Light | Sintesis instrumental orisinal, 96 detik, tidak mengambil rekaman musik luar |
| Cormorant Garamond | Google Fonts resmi, SIL OFL disertakan; WOFF2 latin di-host lokal |
| Source Sans 3 | Google Fonts resmi, SIL OFL disertakan; WOFF2 latin di-host lokal |
| `couple.jpg` | Pexels #1024993, halaman sumber di `/kredit` |
| `celebration.jpg` | Pexels #265947, halaman sumber di `/kredit` |
| `flowers.jpg` | Pexels #931177, halaman sumber di `/kredit` |
| `together.jpg` | Pexels #1444442, halaman sumber di `/kredit` |

File foto Pexels dapat diambil, tetapi halaman detail dan lisensinya mengembalikan penghalang akses otomatis. Karena itu tidak mengklaim verifikasi lisensi individual, nama fotografer, atau model release sudah selesai. Foto dipakai sebagai ilustrasi demo dengan tautan sumber dan pemberitahuan yang terlihat pada kredit. **Sebelum publikasi produksi**, tinjau lisensi dan hak potret secara manual atau ganti dengan foto penyelenggara yang jelas haknya. Foto berlisensi tidak sama dengan karya tanpa hak cipta.

## Belum termasuk dalam penyerahan demo

- OAuth, izin sharing, storage final dan sinkronisasi Google Drive.
- Penghubungan UI ke sesi/kuota server, PostgreSQL persisten terkonfigurasi, login/MFA admin, Storage privat, worker dan moderasi. Fondasi schema/API sesi dan reservasi kuota sudah tersedia terpisah dari demo UI.
- Pembatasan mutlak per perangkat fisik atau manusia. Kebijakan yang disetujui adalah tanpa login tamu, maksimal 7 foto per browser/acara; fingerprinting tidak digunakan.
- Deployment HTTPS publik dan QR final untuk tamu.
- Uji scan dari kertas/TV venue, uji Safari/iOS/Android fisik, sesi cookie produksi, load test atau pemulihan backup produksi.
- Tanggal, venue, dan identitas pasangan yang disetujui pemilik.

QR di `public/qr/` saat ini mengarah ke `http://localhost:3000`; manifest menandainya `productionReady: false`. Ini file nyata untuk pengujian lokal, bukan QR siap cetak untuk acara. Cara mengganti origin ada di README.

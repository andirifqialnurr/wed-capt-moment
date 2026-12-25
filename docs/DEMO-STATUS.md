# Status demo dan bukti pengujian

## Cakupan yang diserahkan

**Demo lokal fungsional, bukan MVP produksi.** Implementasi Next.js/React sudah dapat dibuild dan dijalankan. Foto disimpan di IndexedDB browser, bukan database server atau Google Drive. Tidak ada autentikasi, publikasi bersama lintas perangkat, atau deployment publik yang diklaim selesai.

Tema mengikuti Ivory Botanical dengan ENERGY 3 / RHYTHM 3 / MOTION 2. Ornamen dan musik dibuat orisinal. Data pasangan, tanggal, venue, dan foto ditandai sebagai demo.

## Hasil perintah

| Pemeriksaan | Hasil tercatat |
| --- | --- |
| `npm run typecheck` | PASS, tidak ada error TypeScript |
| `npm run lint` | PASS, tidak ada temuan ESLint |
| `npm test` | PASS, 8 unit test |
| `npm run build` | PASS, optimized production build Next.js |
| `npm run test:e2e` | PASS, 22 test Playwright Chromium |
| `npm audit` | 0 vulnerability yang dilaporkan pada dependency terkunci saat pemeriksaan |
| Console browser | Tidak ada console error atau page error pada inspeksi lima layar utama |
| Axe desktop | Tidak ada pelanggaran otomatis pada 7 halaman yang diperiksa |
| Axe mobile | Tidak ada pelanggaran otomatis pada 5 halaman utama, viewport 390 px |

Ini bukan sertifikasi WCAG, audit keamanan independen, atau jaminan bahwa dependency tidak mempunyai kerentanan yang belum diketahui. Safari/iOS, Android fisik, browser TV nyata, dan cetak QR fisik belum diuji. Lighthouse dan Core Web Vitals lapangan belum diukur.

Test dan konfigurasi: `tests/unit/core.test.ts`, `tests/e2e/demo.spec.ts`, `tests/e2e/fallback.spec.ts`, `playwright.config.ts`.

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
- Supabase Auth/PostgreSQL/Storage, worker, moderasi dan kuota server.
- Jaminan satu orang hanya dapat menggunakan satu identitas.
- Deployment HTTPS publik dan QR final untuk tamu.
- Uji scan dari kertas/TV venue, uji Safari/iOS/Android fisik, deliverability OTP, load test atau pemulihan backup produksi.
- Tanggal, venue, dan identitas pasangan yang disetujui pemilik.

QR di `public/qr/` saat ini mengarah ke `http://localhost:3000`; manifest menandainya `productionReady: false`. Ini file nyata untuk pengujian lokal, bukan QR siap cetak untuk acara. Cara mengganti origin ada di README.

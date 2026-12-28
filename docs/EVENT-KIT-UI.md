# UI perlengkapan acara

## Yang ditambahkan

Halaman **`/e/alya-raka/kit`** melengkapi undangan, foto momen, studio twibbon, album lokal, privasi, dan display dua QR yang sudah ada. Menu **Perlengkapan** dan tautan footer **Cetak QR acara** mengarah ke halaman ini.

- Poster A4 portrait, 210 × 297 mm.
- Kartu meja A6 landscape, 148 × 105 mm, satu kartu per halaman.
- Layar venue 16:9 dengan fullscreen dan tombol keluar.
- Pilihan dua QR, momen saja, atau twibbon saja.
- Pengaturan origin HTTP(S) untuk mencoba QR melalui LAN atau domain sendiri.
- Unduhan PNG/SVG mengikuti alamat yang sudah diterapkan.
- Cetak melalui browser, termasuk pilihan Simpan sebagai PDF pada dialog browser.
- Petunjuk persiapan sebelum, saat, dan setelah acara tanpa tombol izin upload palsu.

Tidak ada tambahan backend, autentikasi admin, kontrol upload server, sinkronisasi Drive, atau deployment publik. Semua lembar cetak dan tampilan TV tetap ditandai **demo**. Mengubah origin hanya memengaruhi state/pratinjau/unduhan pada halaman tersebut, bukan environment atau file QR statis.

## Arah dan alasan desain

Ivory Botanical tetap menjadi arah visual, ENERGY 3 / RHYTHM 3 / MOTION 2. Pada alat cetak, motion dibatasi pada feedback kontrol agar QR stabil saat dipindai.

| Keputusan | Alasan |
| --- | --- |
| Pengaturan di kiri, pratinjau di kanan | Pemilik dapat membandingkan pilihan dengan dokumen yang benar-benar berubah |
| Satu kolom di ponsel, pengaturan dua kolom di tablet, dua panel di desktop | Menghindari preview dan field yang terjepit pada lebar menengah |
| Tautan lompat ke pratinjau pada layar kecil | Tidak memaksa tamu/pemilik scroll manual melewati semua pengaturan |
| Bouquet yang sama dengan sampul | Menghubungkan poster/kartu dengan identitas undangan tanpa aset baru yang tidak relevan |
| QR hitam pada putih dengan quiet zone empat modul | Menjaga pembacaan QR; bunga tidak ditempatkan di atas modul QR |
| Bidang ivory solid di belakang teks | Teks tidak bergantung pada kontras lokal ilustrasi bunga |
| Satu bayangan pada kertas preview | Menjelaskan batas dokumen cetak, bukan membuat seluruh pengaturan mengambang |
| Radio untuk pilihan format dan fungsi | Menunjukkan pilihan tunggal, mendukung keyboard dan state terpilih selain warna |
| Ikon printer dan expand custom | Menjelaskan cetak dan fullscreen, bukan dekorasi generik |
| Ukuran CSS mm untuk cetak | PDF mengikuti dimensi kertas, bukan dimensi viewport |
| Ukuran A6 numerik `148mm 105mm` | Dukungan nama kertas A6 pada CSS browser tidak konsisten; ukuran numerik diuji langsung |
| Peringatan localhost/HTTP/HTTPS terpisah | Memisahkan alamat yang dipilih dari klaim koneksi/domain yang belum diperiksa |

## Bukti pengujian

Versi ini diperiksa dengan typecheck, ESLint, production build, **21 unit test**, dan **28 test Playwright Chromium**. Seluruh pemeriksaan dijalankan ulang melalui skrip Bun 1.4.4 setelah migrasi runner; server Playwright juga memakai Bun. Suite lama tetap memeriksa navigasi yang berubah. `bun audit` diperiksa terpisah; hasil terakhir tersedia pada status demo.

| Interaksi | Hasil |
| --- | --- |
| Format Poster / Kartu / TV | Pratinjau memakai format dan rasio yang sesuai |
| Dua QR / Momen / Twibbon | Gambar dan label berubah; satu fungsi menghasilkan satu QR |
| Alamat dengan path | Ditolak dengan pesan validasi dan `aria-invalid` |
| Protokol/credential/query/hash | Ditolak melalui unit test normalisasi origin |
| Alamat LAN | URL pratinjau dan PNG hasil unduh didekode ke origin LAN yang diterapkan |
| Gunakan alamat browser | Field dan QR kembali memakai origin browser |
| Coba tautan | Membuka jendela baru menuju halaman momen pada pengujian localhost |
| Unduh PNG/SVG | File nyata; PNG didekode dengan jsQR, SVG berisi markup SVG |
| Cetak poster/kartu | Handler memanggil `window.print`; persiapan menunggu font dan decode gambar |
| PDF A4 dan A6 | Masing-masing satu halaman; dimensi diperiksa dengan pdf-lib untuk dua QR dan kedua mode satu QR |
| Konten kertas | Inspeksi screenshot print A4/A6; tidak ada overflow sheet pada mode dua QR |
| Fullscreen TV | Membuka/menutup Fullscreen API, tombol keluar terlihat, fokus kembali ke pemicu |
| Fullscreen ditolak | Pesan error nyata, bukan toast sukses palsu |
| Keyboard | ArrowRight mengubah radio; link lompat menuju judul pratinjau |
| Responsif | Tiga format diuji di 320, 390, 640, 768, 1024, 1440, 1920, dan 3840 CSS px tanpa overflow halaman |
| Text resize | Teks 200% pada viewport 320 px diperiksa; field memakai tinggi minimum, bukan tinggi tetap yang memotong teks |
| Axe | Ketiga format, desktop 1440 px dan mobile 390 px, tidak ditemukan pelanggaran otomatis pada tag WCAG yang diuji |
| Console | Tidak ada console error/page error pada inspeksi kit dan fullscreen |

Dialog cetak OS, printer fisik, scan hasil kertas, Safari/iOS/Android fisik, dan browser TV venue belum diuji. PDF berasal dari renderer Chromium, bukan bukti hasil cetak fisik. Lighthouse dan Web Vitals lapangan belum diukur.

## Delivery gate

**PASS untuk UI demo.** Batas produksi dan kebutuhan pemeriksaan fisik tetap diungkapkan di UI dan panduan. Gate ini melengkapi [gate demo sebelumnya](DEMO-STATUS.md), bukan mengubahnya menjadi klaim produksi siap.

### Hard gate

| Aturan | Status dan bukti |
| --- | --- |
| R-02 | PASS, copy baru diperiksa tanpa em dash |
| R-03 | PASS, reflow tiga format di delapan lebar; kontrol utama minimal 44 px; text resize diuji |
| R-17 | PASS, angka adalah ukuran kertas, rasio, atau kuota demo yang dinyatakan; tidak ada statistik buatan |
| R-18 | PASS, tidak ada testimonial |
| R-23 | PASS, poster/kartu/TV diminta pemilik; memakai bouquet dan identitas demo yang sudah tersedia |
| R-24 | PASS, menu baru menuju rute kit nyata, footer dan undangan tetap dapat dibuka |
| R-25 | PASS, pasangan warna mengikuti token teruji; axe desktop/mobile pada semua format tidak menemukan pelanggaran otomatis |
| R-26 | PASS, radio mengubah dokumen, alamat mengubah QR, download menghasilkan file, print/fullscreen memanggil API browser |
| R-27 | PASS, QR memiliki loading dan error dengan retry; input invalid dan kegagalan fullscreen punya pesan |
| R-28 | PASS, tidak menambah FAQ |
| R-32 | PASS, radio native, label field, focus ring, link lompat, dan pengembalian fokus fullscreen diuji |
| R-33 | PASS, source ditulis langsung; tidak memakai script pengganti teks untuk mem-patch CSS |
| R-34 | PASS, tema terang tetap, tidak menambah toggle tema yang tidak lengkap |
| R-35 | PASS, build dan 28 test browser dijalankan; hasil tindakan tercatat di atas |
| R-36 | PASS, domain HTTPS tidak diklaim sudah hidup; tidak mengklaim backend/Drive aktif atau hasil printer fisik |
| R-37 | PASS, arahan dari design system dipertahankan sebelum implementasi |
| R-38 | PASS, nama/tanggal/kertas dan TV menampilkan demo; halaman bukan dashboard admin produksi |
| R-39 | PASS, native control, label, alt, cursor, state, dan focus; tidak ada gerakan baru tanpa jeda |
| R-40 | PASS, QR dan ornamen punya dimensi; tidak menambah script render-blocking atau media tanpa ruang |

### Purpose gate

| Aturan | Status dan bukti |
| --- | --- |
| R-01 | PASS, palette ivory/green/rose/gold yang sama, tanpa gradient UI baru |
| R-04 | PASS, printer untuk cetak dan expand untuk fullscreen, fungsi tertulis di tombol |
| R-06 | PASS, serif untuk dokumen undangan dan sans untuk kontrol; tidak menambah font |
| R-07 | PASS, tidak menambah grid atau pola background teknis |
| R-08 | PASS, panah hanya menunjukkan navigasi/tujuan tautan |
| R-09 | PASS, peringatan demo/origin menyatakan kondisi nyata, bukan badge marketing |
| R-10 | PASS, tidak menambah glassmorphism |
| R-12 | PASS, shadow hanya pada kertas untuk membedakan batas cetakan dari kanvas preview |
| R-13 | PASS, tidak ada glow |
| R-14 | PASS, pilihan format berulang untuk perbandingan tugas yang sama, bukan kartu fitur marketing |
| R-19 | PASS, QR statis, hanya feedback kontrol; reduced motion tetap berlaku |
| R-22 | PASS, bouquet mengikat perlengkapan dengan tema undangan yang diminta |

### Liveliness

| Pemeriksaan | Status dan bukti |
| --- | --- |
| Dial eksplisit | PASS, ENERGY 3 / RHYTHM 3 / MOTION 2 sesuai tema; dokumen QR sengaja statis |
| Konsistensi | PASS, bunga padat di sudut kertas, pengaturan lebih tenang |
| Focal point | PASS, kertas/QR menjadi fokus panel preview |
| Whitespace | PASS, memisahkan kontrol, dokumen, unduhan, dan panduan penggunaan |
| Aksen | PASS, emas untuk bingkai dan ornamen tipografis |
| Motif | PASS, bouquet diagonal dan serif yang sama dengan undangan |
| Design read | PASS, halaman perlengkapan dibaca sebagai alat pengantin dengan gaya undangan, bukan dashboard generik |

### Craftsmanship dan quality locks

| Aturan | Status dan bukti |
| --- | --- |
| C-1 | PASS, keputusan utama dan tujuan dicatat pada tabel alasan |
| C-2 | PASS, tidak ada tombol publikasi, koneksi Drive, atau on/off upload palsu |
| C-3 | PASS, seluruh panel mendukung pemilihan, cetak, atau penggunaan QR |
| C-4 | PASS pada browser yang diuji; loading/error/keyboard/reflow/print/fullscreen tercakup, batas perangkat fisik tetap disebut |
| C-5 | PASS, hasil pengujian mengacu pada perintah dan file test, bukan klaim umum |
| R-05 | PASS, layout dibangun dari kontrol dan dokumen, bukan template landing atau dashboard metrik |
| R-11 | PASS, radius mengikuti UI awal; kertas persegi dan radio pilihan bukan pill berlebihan |
| R-15 | PASS, CTA spesifik Cetak poster, Terapkan alamat, Unduh PNG/SVG, dan Tampilkan layar penuh |
| R-16 | PASS, copy menjelaskan fungsi dan batas aktual, bukan buzzword |
| R-20 | PASS, perlengkapan tetap memiliki identitas Ivory Botanical |
| R-21 | PASS, tema terang sesuai undangan kertas dan pratinjau cetak |
| R-29 | PASS, tidak menambah warna inti atau accent baru |
| R-30 | PASS, bukan salinan template undangan atau dashboard pihak lain |
| R-31 | PASS, warna/layout/font/spacing/preview/ornamen punya alasan yang dicatat |

## Menjalankan dan mencoba

Panduan langkah demi langkah, termasuk tes lewat Wi-Fi dan cara menyimpan PDF: [UI test guide](UI-TEST-GUIDE.md).

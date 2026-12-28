# Responsivitas lintas halaman dan browser

## Cakupan

Audit dan perbaikan reflow pada undangan, berbagi momen, studio twibbon, album, perlengkapan, display QR, privasi, kredit, dan halaman 404. Tema **Ivory Botanical**, ENERGY 3 / RHYTHM 3 / MOTION 2, dipertahankan. Ini perbaikan layout dan kompatibilitas demo, bukan implementasi backend atau redesign identitas.

CSS viewport berbeda dari resolusi panel fisik. TV 4K dapat melaporkan viewport 1920 px; hasil ini tidak menjamin semua perangkat atau browser lama mempunyai perilaku identik.

## Yang diperbaiki dan alasannya

| Bagian | Perubahan dan tujuan |
| --- | --- |
| Gutter, tombol, dialog | Padding mengikuti ruang layar agar teks 200% tidak menghabiskan bidang konten. Tombol/link pendek mendapat area minimal 44 px. Tidak menyembunyikan overflow seluruh halaman. |
| Header dan undangan | Container queries berbasis rem menyesuaikan navigasi, hero, narasi pasangan, jadwal, dan ajakan twibbon saat ruang konten tidak cukup. Nama Raka tidak lagi terpecah di tengah kata pada teks 200%. |
| Galeri | Empat kolom dapat menjadi dua atau satu berdasarkan ruang konten dan ukuran teks. Caption tamu membungkus, bukan keluar dari thumbnail. |
| Lightbox | Navigasi bawah membungkus dan dialog dapat discroll secara native. Tombol Sebelumnya/Berikutnya tidak dipaksa dalam satu baris sempit. |
| Foto pilihan | Grid mempertahankan thumbnail dan tombol hapus 44 px; nama file dan metadata pindah ke baris berikutnya jika diperlukan. Nama file panjang tetap terlihat. |
| Kuota | Judul dan penghitung dapat bertumpuk pada ruang sangat sempit agar judul tidak dipaksa menjadi kolom beberapa huruf. |
| Bingkai | Auto-fit dan pembungkusan nama menjaga ketiga radio tetap terbaca. Indikator terpilih diletakkan di dalam bingkai agar tidak meluber ke target sebelahnya. |
| Artwork | Monogram, contoh twibbon kecil, caption dekoratif, dan teks di dalam pratinjau mengikuti bidang artwork. Informasi acara serta instruksi kamera/pemilih foto tetap tersedia di luar artwork dengan teks yang dapat diperbesar. Caption tidak lagi tertutup bunga. |
| Kamera landscape | Pada landscape pendek yang cukup lebar, video dan kontrol berdampingan. Pratinjau tetap terlihat ketika pengguna menggulir kontrol dengan teks besar; portrait tetap bertumpuk. |
| Fokus kamera | Fokus kembali ke tombol pembuka secara eksplisit, termasuk WebKit ketika klik mouse tidak memberi fokus native pada tombol. |
| Perlengkapan | Toolbar membungkus dan padding pratinjau adaptif. Ukuran teks dasar dokumen memakai cqw agar line box dari font UI 200% tidak mendorong tanggal, ucapan terima kasih, dan catatan demo keluar kertas. Ukuran cetak mm tetap sama. |
| Display besar | Pada viewport besar dan cukup tinggi, QR dan teks menyesuaikan tinggi layar dengan batas maksimum; undangan biasa tetap dibatasi lebar baca. |
| Kredit | Nama file/tautan panjang membungkus, dan tautan lisensi mendapat area sentuh yang memadai. |

### Kompatibilitas penyimpanan yang ditemukan

Pengujian simpan foto di WebKit menghasilkan `UnknownError: Error preparing Blob/File data to be stored in object store`. Ini bukan bukti kuota pengguna penuh.

`src/lib/demo-store.ts` sekarang menyimpan **ArrayBuffer + MIME type**, kemudian membentuk Blob ketika album dibaca. Konversi dilakukan sebelum transaksi dimulai; hitungan dan penulisan tetap berada dalam satu transaksi readwrite. Database dan object store tidak diganti atau direset. Rekaman Blob lama tetap didukung dan diuji dengan membandingkan hasil unduhan terhadap bytes foto asli.

Foto tetap lokal per browser. Ini tidak menambahkan Google Drive, album lintas perangkat, sesi server, atau kuota perangkat fisik.

## Matriks pengujian

Suite `tests/responsive/layout.spec.ts` dijalankan pada **Chromium, Firefox, dan WebKit**, masing-masing 30 tes, total **90 tes lulus**.

Sembilan rute pada setiap viewport: `/`, `/e/alya-raka`, `/e/alya-raka/moments`, `/e/alya-raka/twibbon`, `/e/alya-raka/album`, `/e/alya-raka/kit`, `/e/alya-raka/display`, `/privasi`, `/kredit`. Rute 404 diperiksa terpisah.

| Kondisi | Ukuran CSS px |
| --- | --- |
| Sangat sempit dan ponsel | 280 × 653, 320 × 568, 390 × 844, 480 × 800 |
| Landscape pendek | 568 × 320, 640 × 360, 844 × 390 |
| Tablet dan laptop | 768 × 1024, 1024 × 768, 1280 × 720 |
| Desktop | 1440 × 900, 1920 × 1080 |
| Ultrawide dan 4K | 2560 × 1440, 3440 × 1440, 3840 × 2160, 5120 × 1440 |
| Teks 200%, tinggi 800 px | Lebar 240, 280, 320, 640, 768, 1024 |
| Interaksi dengan teks 200% | Lebar 280, 320, 390; album tersimpan dan reset pada 280 |
| Format dokumen, teks 200% | Lebar 280, 768, 1440; A4, A6, TV; dua QR, momen saja, twibbon saja |

Pemeriksaan tambahan dengan mengubah viewport tanpa reload melintasi 30 lebar di sekitar breakpoint, termasuk 303/304/305, 479/480/481, 767/768/769, 791/792/793, 1023/1024/1025, 1279/1280/1281, dan 2559/2560/2561. Delapan rute diperiksa pada setiap engine, total **720 perubahan viewport** tanpa overflow halaman atau console/page error.

Pengujian teks memakai `html { font-size: 200% }`. Ini menguji text resize dan reflow, bukan simulasi sempurna seluruh browser zoom, pinch zoom, pengaturan teks OS, atau keyboard virtual. Navigasi keyboard WebKit macOS memakai Option+Tab sesuai perilaku native Safari.

### Hasil perintah

| Perintah | Hasil |
| --- | --- |
| `bun run typecheck` | PASS |
| `bun run lint` | PASS |
| `bun run test` | PASS, 29 unit test |
| `bun run build` | PASS, production build |
| `PLAYWRIGHT_PORT=3010 bun run test:e2e` | PASS, 41 tes Chromium |
| `PLAYWRIGHT_PORT=3010 bun run test:responsive` | PASS, 90 tes lintas engine |

Suite utama tetap memeriksa kuota gabungan tujuh foto, transaksi dua tab, PNG 1080 × 1350, QR, fullscreen, serta satu halaman PDF dengan ukuran A4/A6 yang benar. Tes kamera tambahan memastikan live view dan review terlihat penuh pada 568 × 320 dan 844 × 390, baik teks 100% maupun 200%, menggunakan kamera virtual Chromium.

Axe dengan tag WCAG 2 A/AA, 2.1 AA, dan 2.2 AA tidak menemukan pelanggaran otomatis pada sembilan rute di 320 px/teks 200% dalam ketiga engine. Ini bukan sertifikasi WCAG atau pengganti pemeriksaan pembaca layar.

## Bukti interaksi

| Elemen | Perilaku yang diperiksa |
| --- | --- |
| Pilih foto | File bernama panjang masuk daftar; tombol hapus menghilangkan pilihan tanpa menyimpan. |
| Menu ponsel | Buka menu, periksa target sentuh, lalu Album kenangan benar-benar membuka album. |
| Foto contoh | Tab menampilkan foto, klik membuka dialog, Berikutnya mengganti pilihan, Escape menutup. |
| Ketiga bingkai | Radio terpilih berubah; nama tidak keluar dari label. |
| Crop keyboard | ArrowRight mengubah zoom menjadi 1.05; Reset posisi mengembalikan 1. |
| Ekspor twibbon | Download menghasilkan file PNG; kuota tetap tujuh saat hanya mengunduh. |
| Simpan momen | Persetujuan dan submit menghasilkan foto lokal; album tetap berisi foto setelah reload pada ketiga engine. |
| Unduh album | File JPEG nyata dapat dibaca, dimensi maksimal 1600 px, bukan hanya pesan sukses. |
| Reset album | Batal mempertahankan foto; konfirmasi menghapus foto dan menampilkan keadaan kosong. |
| Kamera error | Izin ditolak menampilkan pesan dan retry; Escape menutup dan mengembalikan fokus. |
| Kamera landscape | Ambil foto menghasilkan review dan menghentikan track; Gunakan foto membuka editor yang siap ekspor. |
| Format/QR | Pilihan A4/A6/TV dan satu/dua QR mengubah dokumen; isi tidak meluber secara horizontal atau vertikal. |
| Keyboard menu | Enter membuka menu, Tab/Option+Tab mencapai tautan, Enter menavigasi. |
| 404 | Acara tidak dikenal mengembalikan HTTP 404; Buka undangan demo menuju rute nyata. |
| Data lama | Foto Blob dari format penyimpanan lama tetap muncul dan bytes unduhannya tidak berubah. |

Inspeksi visual mencakup hero ponsel/desktop/teks 200%, studio ponsel, lightbox teks 200%, kamera landscape, pratinjau poster sempit, dan display 4K. Artefak lokal di `.artifacts/responsive/`, hasil suite JSON di `.artifacts/`, dan laporan Playwright merupakan file pengujian yang diabaikan git, bukan aset aplikasi.

## Scoped delivery gate

**PASS untuk perbaikan reflow dan kompatibilitas demo pada engine/ukuran yang dicatat.** Gate lengkap identitas awal tetap di [status demo](DEMO-STATUS.md). Tidak ada halaman, tema, atau aset merek baru dalam perubahan ini.

| Aturan terkait | Bukti |
| --- | --- |
| R-02, R-15, R-16 | PASS, instruksi menunjuk Buka kamera/pilih foto; tidak menambah buzzword, CTA generik, atau em dash. |
| R-03 | PASS, matriks tiga engine, target sentuh, batas breakpoint, nama panjang, dialog, nama pengantin, dan pembungkusan bingkai diuji. Overflow horizontal dicek terpisah dari clipping isi, termasuk tinggi dokumen cetak. |
| R-05, R-06, R-20, R-31 | PASS, reflow mengikuti lebar konten dan kebutuhan membaca teks besar; alasan tercatat pada tabel perubahan. Serif/sans dan komposisi botanical dipertahankan. |
| R-17, R-36, R-38 | PASS, hitungan tes berasal dari hasil runner; kuota tetap data IndexedDB. Tidak mengklaim dukungan semua hardware, integrasi Drive, atau metrik performa yang tidak diukur. |
| R-23, R-37 | PASS, mengikuti arah Ivory Botanical yang disetujui; tidak menciptakan identitas, orang, gambar, atau navigasi baru. |
| R-24, R-26 | PASS, menu, galeri, radio, slider, download, simpan/reset, kamera, format, dan tautan pemulihan benar-benar dijalankan. |
| R-25 | PASS, palet tidak diganti, pasangan warna solid mengacu perhitungan design system; axe dijalankan ulang pada teks 200% dan pada live/review kamera. Teks informasi tidak diletakkan langsung di atas video. |
| R-27 | PASS, empty/error tetap memberi tindakan berikutnya; error storage, penolakan kamera, kuota penuh, dan fallback tersedia. |
| R-32, R-39 | PASS, kontrol native dan label dipertahankan, keyboard/radio/slider/Escape/fokus diuji. Teks artwork yang redundan ditandai dekoratif; informasi dan instruksi nyata tetap di luar artwork. |
| R-33 | PASS, perubahan dibuat langsung di CSS/komponen/library. Skrip inspeksi hanya menghasilkan artefak pengujian, tidak mem-patch source. |
| R-34 | PASS, satu tema terang tetap mengikuti identitas kertas; tidak menambah toggle atau tema yang belum diuji. |
| R-35 | PASS, build, 41 tes utama, 90 tes responsif, pemeriksaan console, inspeksi screenshot, dan bukti interaksi dicatat. |
| R-40 | PASS, dimensi/aspect ratio media dipertahankan; tidak menambah script pihak ketiga atau menyembunyikan hero di balik loading lazy. |
| C-1 sampai C-5 | PASS dalam cakupan yang diuji: perubahan punya alasan, tugas tetap berfungsi, konten demo jujur, reflow/state/keyboard diperiksa, dan keterbatasan diungkapkan. |

Checklist UI/layoutmobile/human untuk perubahan ini: mobile berbeda dari desktop; rentang tengah diperiksa; grid dapat bertumpuk; target sentuh dan focus ring dipertahankan; menu bukan hover-only; tidak menutup konten dengan overflow halaman; teks 200% tidak memotong kontrol; motion/reduced motion dan palet tetap mengikuti gate awal. Tidak ada navigasi fixed baru. Pemeriksaan keyboard virtual fisik masih di luar cakupan.

Blok yang tidak diubah: aset floral/musik, isi acara, kebijakan tanpa login tamu, identitas/palet, pola animasi, dan integrasi produksi. Aturan Purpose-Gate/Quality Locks selebihnya tetap mengacu pada gate awal; tidak menambah teknik visual baru.

## Batas pemeriksaan

- Belum diuji pada HP/tablet/TV fisik, kamera nyata, keyboard virtual, notch/foldable nyata, pembaca layar, atau printer venue.
- WebKit Playwright bukan bukti telah menguji aplikasi Safari/iOS tertentu; Firefox dan Chromium yang diuji juga mempunyai versi tertentu, bukan semua rilis lama.
- Kamera nyata memerlukan HTTPS tepercaya atau localhost. Pengujian kamera virtual tidak meminta akses hardware pengguna.
- Lighthouse, Core Web Vitals lapangan, scan QR dari jarak venue, dan load test belum diukur.
- Backend, server quota, moderasi, dan Google Drive masih belum terhubung. Review hak aset dan domain final tetap diperlukan sebelum rilis.

## Menjalankan ulang

```bash
bunx --bun playwright install chromium firefox webkit
bun run typecheck
bun run lint
bun run test
bun run build
PLAYWRIGHT_PORT=3010 bun run test:e2e
PLAYWRIGHT_PORT=3010 bun run test:responsive
```

Gunakan port terpisah agar dev server di 3000 tidak dihentikan. Kedua suite dijalankan berurutan karena berbagi server/report directory. Browser context pengujian terisolasi dari album dan izin browser pengguna.

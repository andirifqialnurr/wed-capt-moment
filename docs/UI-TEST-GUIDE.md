# Cara menjalankan dan mencoba UI

## 1. Jalankan aplikasi

Memerlukan **Bun 1.4.4+**. Buka terminal:

```bash
cd "/Users/macbookpro/Documents/Little Project/wed-cap-moment"
bun install
bun run dev
```

Biarkan terminal tetap berjalan, lalu buka **http://localhost:3000**. Jika server sudah berjalan dari sesi sebelumnya, cukup buka URL tersebut. Jangan menjalankan beberapa server di port yang sama. Bila Next.js memilih port lain, gunakan alamat yang tercetak pada terminal.

Untuk menghentikan server yang dijalankan dari terminal sendiri, tekan **Ctrl+C** pada terminal tersebut.

Build dan mode produksi lokal, sebagai alternatif dev:

```bash
bun run build
bun run start
```

Tidak memerlukan akun Google, secret, database, atau konfigurasi Supabase untuk menguji UI demo ini.

## 2. Halaman yang bisa dicoba

| Tampilan | Alamat |
| --- | --- |
| Undangan floral | `/` |
| Berbagi momen | `/e/alya-raka/moments` |
| Studio twibbon | `/e/alya-raka/twibbon` |
| Album lokal | `/e/alya-raka/album` |
| Perlengkapan acara | `/e/alya-raka/kit` |
| Dua QR sederhana | `/e/alya-raka/display` |
| Privasi demo | `/privasi` |
| Kredit aset | `/kredit` |

## 3. Mencoba undangan

1. Buka halaman utama, tekan **Buka undangan**.
2. Tekan **Putar musik**, lalu matikan kembali untuk mencoba kedua state. Audio tidak diputar otomatis.
3. Coba **Simpan jadwal**, tautan lokasi, dan foto pada galeri.
4. Pada lightbox foto, coba Sebelumnya/Berikutnya dan tutup dengan Escape.
5. Perkecil lebar browser atau gunakan mode perangkat pada DevTools. Pada ponsel, gunakan tombol Menu untuk berpindah halaman.

Nama Alya/Raka, tanggal, lokasi, dan foto adalah contoh, bukan acara nyata.

## 4. Mencoba foto dan twibbon

1. Buka **Bagikan momen**. Pilih JPG/PNG/WebP, lihat pratinjau, dan coba hapus salah satu pilihan.
2. Centang persetujuan lalu simpan ke demo. Foto diproses dan disimpan di browser, tidak dikirim ke Drive.
3. Buka **Album kenangan**, lihat foto yang baru disimpan. Reload halaman untuk memeriksa data lokalnya masih ada.
4. Buka **Studio twibbon**, pilih bingkai, lalu tekan **Buka kamera**. Browser baru meminta izin setelah tombol ditekan. Izinkan kamera; mikrofon tidak diminta.
5. Sesuaikan posisi di pratinjau 4:5. Pilih Mode cermin bila diinginkan. Ganti kamera tersedia jika browser melaporkan lebih dari satu kamera.
6. Tekan **Ambil foto**. Kamera berhenti dan hasil muncul untuk ditinjau. Pilih **Ambil ulang** jika belum sesuai, atau **Gunakan foto** untuk memasukkannya ke bingkai.
7. Alternatifnya, pilih foto sendiri dari galeri atau gunakan foto contoh. Jika kamera gagal, dialog menyediakan pesan dan pilihan galeri.
8. Geser foto atau gunakan slider zoom/posisi. Coba Reset posisi.
9. Tekan **Unduh foto PNG**, periksa file hasilnya berukuran 1080 × 1350.
10. Jika ingin, beri persetujuan dan simpan hasil ke album demo. Ini memakai satu slot dari kuota 7 yang sama. Membuka kamera, mengambil ulang, dan download saja tidak memakai kuota.
11. Setelah 7 slot terpakai, simpan album tidak tersedia, tetapi download twibbon tetap dapat digunakan.
12. Untuk mengulang tes, buka album dan gunakan **Reset album & kuota demo**. Reset ini menghapus foto lokal.

Cookie dan kuota server belum aktif. Demo memakai IndexedDB. Browser lain, mode privat, atau menghapus data situs menghasilkan album/kuota demo yang berbeda. Jangan gunakan demo sebagai satu-satunya arsip foto.

## 5. Mencetak poster atau kartu meja

1. Buka menu **Perlengkapan**, atau langsung `/e/alya-raka/kit`.
2. Pilih **Poster A4** atau **Kartu meja A6**.
3. Pilih **Dua QR**, **Momen saja**, atau **Twibbon saja**. Pratinjau berubah sesuai pilihan.
4. Pastikan **Alamat website untuk QR** benar. Localhost hanya bisa digunakan dari komputer itu sendiri, bukan dari HP lain.
5. Tekan **Cetak poster A4** atau **Cetak kartu meja A6**.
6. Di dialog browser, pilih printer atau **Simpan sebagai PDF**.
7. Pilih ukuran A4 untuk poster, atau kertas A6 landscape 148 × 105 mm untuk kartu. Skala 100%, tanpa header/footer browser. Aktifkan grafis latar untuk mempertahankan warna ivory dan bunga.
8. Periksa pratinjau cetak dan coba satu lembar sebelum mencetak banyak.

Ukuran A6 bukan berarti empat kartu otomatis disusun pada satu A4. Versi ini menghasilkan satu kartu per halaman A6. Untuk menghemat kertas, gunakan pengaturan beberapa halaman per lembar pada printer/PDF viewer bila tersedia.

Di bawah pratinjau terdapat unduhan **PNG** dan **SVG** QR individual. File-file tersebut mengikuti alamat yang sedang diterapkan pada halaman, bukan alamat draft yang belum ditekan Terapkan.

Simpan sebagai PDF menggunakan dialog browser, bukan tombol unduhan PDF langsung. Tata letak keluaran PDF Chromium sudah diuji otomatis; dialog printer dan hasil cetak fisik bergantung pada perangkat/printer dan belum diuji di venue.

Kamera browser memerlukan **HTTPS atau localhost**. Untuk tes komputer, `http://localhost:3000` dapat dipakai. Untuk HP, gunakan origin HTTPS yang dipercaya browser; `http://192.168...` bukan secure context sehingga kamera langsung tidak tersedia. Jangan mengabaikan peringatan sertifikat atau mematikan keamanan browser sebagai solusi. Izin situs dan izin kamera pada pengaturan sistem operasi juga harus tersedia.

Tutup dialog atau tekan Escape untuk menghentikan kamera. Pindah tab/aplikasi dan meninggalkan halaman juga menghentikan kamera; aplikasi tidak menyalakannya kembali tanpa tindakan pengguna. Stream hanya dipakai sebagai pratinjau lokal, tanpa rekaman video/audio atau upload otomatis.

## 6. Mencoba QR dari HP

1. Sambungkan komputer dan HP ke Wi-Fi yang sama.
2. Pastikan server Next.js masih berjalan. Script dev/start sudah memakai `0.0.0.0` agar dapat diakses melalui jaringan lokal.
3. Cari IP Wi-Fi komputer. Di macOS, lihat System Settings > Wi-Fi > Details > TCP/IP, atau jalankan `ipconfig getifaddr en0` bila Wi-Fi berada pada interface en0.
4. Buka dari HP, misalnya `http://192.168.1.10:3000`. Ganti IP dan port sesuai komputer Anda, jangan menyalin angka contoh sebagai IP sebenarnya.
5. Di halaman Perlengkapan pada komputer, masukkan origin tersebut dan tekan **Terapkan alamat**. Jika halaman sudah dibuka dari alamat LAN, gunakan **Gunakan alamat browser**.
6. Scan kedua QR pada layar komputer. Keduanya harus membuka fungsi berbeda untuk acara yang sama.

Mengubah alamat QR tidak membuat komputer bisa dijangkau otomatis. Firewall harus mengizinkan Bun, jaringan tamu tidak boleh mengisolasi perangkat, dan tidak boleh ada pembatasan koneksi antarperangkat. Uji URL langsung di HP sebelum menyalahkan QR.

Tes QR menggunakan IP LAN HTTP hanya menguji tautan, undangan, galeri, dan pengolahan foto yang dipilih. Kamera langsung tetap memerlukan HTTPS di HP.

Foto yang disimpan dari HP tidak muncul di komputer pada demo ini karena penyimpanannya masih lokal per browser. Ini bukan indikasi QR gagal. Galeri lintas perangkat memerlukan backend produksi.

## 7. Mencoba TV

1. Pada halaman Perlengkapan, pilih **Layar TV**.
2. Tekan **Tampilkan layar penuh**. QR, alamat, dan label pada pratinjau yang sama ditampilkan dalam layout 16:9.
3. Tekan **Keluar layar penuh**, atau Escape jika didukung browser. Fokus keyboard kembali ke tombol pembuka.
4. Jika browser menolak fullscreen, pesan error ditampilkan. Halaman dua QR sederhana di `/e/alya-raka/display` juga dapat dibuka pada browser TV.

Tidak ada slideshow atau musik otomatis. Tidak ada tombol izin upload yang pura-pura terhubung: membuka/menutup upload dan akses admin baru ditambahkan bersama backend.

## 8. Pemeriksaan otomatis

```bash
bun run typecheck
bun run lint
bun run test
bun run build
bunx --bun playwright install chromium firefox webkit
bun run test:e2e
bun run test:responsive
```

Gunakan `bun run test` untuk Vitest, bukan `bun test` bawaan Bun. Dependency dikunci di `bun.lock`; untuk CI gunakan `bun install --frozen-lockfile`. Skrip memakai runtime Bun melalui `--bun`, dan Playwright menjalankan server dengan `bun run start` pada port 3000. Hentikan dev server sebelum menjalankan suite pada port yang sama agar tidak memakai instance dengan build/konfigurasi berbeda. Alternatif tanpa menghentikan port 3000: `PLAYWRIGHT_PORT=3010 bun run test:e2e`. Test kamera menggunakan kamera virtual dan izin browser test yang terisolasi, bukan kamera fisik Anda. Test memeriksa penyimpanan lokal, kuota, unduhan PNG, QR, layout, aksesibilitas otomatis, fullscreen, serta ukuran/jumlah halaman PDF.

Suite responsif memakai konfigurasi terpisah untuk Chromium, Firefox, dan WebKit. Jalankan `PLAYWRIGHT_PORT=3010 bun run test:responsive` untuk mempertahankan dev server di port 3000. Suite ini memeriksa sembilan rute, lebar 280–5120 CSS px, landscape pendek, teks 200%, nama file panjang, lightbox, menu, pemilih bingkai, pratinjau cetak, serta penyimpanan/unduhan/reset foto. Ada stress test tambahan pada 240 px dengan teks 200%.

Untuk pemeriksaan manual, tarik lebar browser melewati breakpoint, putar HP, dan coba zoom browser 200% serta pembesaran teks sistem. Periksa nama pengantin tetap utuh, tombol dapat dijangkau tanpa geser horizontal, dan isi poster/kartu tidak keluar dari bidang kertas. Pada Safari macOS, gunakan Option+Tab atau aktifkan pengaturan navigasi keyboard Safari untuk menyertakan tautan. Kamera landscape menempatkan pratinjau dan kontrol berdampingan bila ruang cukup; dialog tetap bisa discroll saat teks diperbesar.

Pengujian engine otomatis tidak menggantikan HP, keyboard virtual, kamera, printer, atau TV fisik. Lihat [cakupan dan hasil audit responsif](RESPONSIVE-UI.md).

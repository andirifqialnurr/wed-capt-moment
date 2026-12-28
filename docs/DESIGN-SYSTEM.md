# Design system

Status: arah desain dari brief yang sudah diterapkan pada demo lokal. Lihat [laporan demo](DEMO-STATUS.md) untuk hasil pengujian, perbaikan reflow, dan batas cakupannya. Nilai dalam dokumen ini tetap menjadi arahan desain; implementasi dapat memakai penyesuaian yang sudah diuji.

## 1. Arah visual

**Ivory Botanical:** undangan editorial dengan bunga taman berlapis, bidang kertas ivory, dedaunan hijau tua, kelopak dusty rose, dan aksen emas kusam.

Pembacaan brief: undangan pernikahan untuk tamu lintas usia, bergaya floral mewah, dengan **ENERGY 3 / RHYTHM 3 / MOTION 2**. Energi berasal dari komposisi bunga dan nama pengantin, bukan dari semua elemen yang bergerak.

Identitas utama: dua rangkaian bunga diagonal yang membingkai area nama, garis lengkung menyerupai gerbang taman pada foto, serta judul serif editorial. Ornamen padat di sampul dan penutup, lebih tenang di detail acara, hampir tidak ada di area formulir.

Tema terang tetap digunakan karena konsep undangan kertas dan kebutuhan melihat foto secara netral. Tidak ada toggle dark mode pada MVP. Ini keputusan identitas, bukan keterbatasan responsivitas.

## 2. Alasan keputusan visual

| Keputusan | Tujuan |
| --- | --- |
| Ivory, bukan putih dingin | Memberi kesan kertas undangan dan mengikat warna bunga |
| Hijau tua untuk teks/aksi | Menjaga kontras dan mengulang warna dedaunan |
| Rose pada bunga, bukan semua tombol | Memberi kehangatan tanpa mengaburkan hierarki tindakan |
| Emas kusam hanya aksen | Mengingatkan foil cetak tanpa kilau berlebihan |
| Serif pada nama dan judul | Menyampaikan karakter formal undangan |
| Sans pada informasi dan formulir | Membantu membaca waktu, lokasi, kuota, dan pesan error |
| Komposisi berubah per bagian | Membedakan narasi pasangan, informasi acara, dan tugas upload |
| Ruang kosong di tengah bunga | Menjaga nama, tanggal, dan tindakan utama tetap jelas |
| Panel sederhana di upload | Tamu berfokus pada foto dan progres, bukan dekorasi |
| Bayangan hanya dialog dan kontrol mengambang | Menandai lapisan interaksi di atas konten |

Tidak menggunakan glassmorphism, glow, confetti loop, atau petal animation tanpa henti. Kesan ramai berasal dari aset floral yang terkomposisi, bukan menumpuk efek.

## 3. Token warna

```css
:root {
  --color-paper: #fbf7ef;
  --color-surface: #ffffff;
  --color-ink: #243d34;
  --color-muted: #5f6259;
  --color-action: #243d34;
  --color-on-action: #ffffff;
  --color-rose: #93615e;
  --color-gold: #806329;
  --color-control-border: #85745d;
  --color-focus: #243d34;
  --radius-control: 0.5rem;
  --radius-panel: 1rem;
  --radius-photo: 45% 45% 0.75rem 0.75rem;
}
```

Hijau dan rose adalah warna inti, emas satu aksen; ivory/putih berfungsi sebagai netral. Warna bunga boleh memiliki variasi tonal sebagai gambar, bukan menambah warna semantik UI. Status menggunakan label dan bentuk, bukan warna saja; error dapat memakai rose dengan teks jelas.

### Pasangan kontras yang sudah dihitung

Hasil checker WCAG dari token solid, dibulatkan dua desimal:

| Foreground / background | Rasio | Penggunaan |
| --- | --- | --- |
| `#243D34` / `#FBF7EF` | 10,97:1 | Teks utama |
| `#5F6259` / `#FBF7EF` | 5,82:1 | Teks pendukung |
| `#FFFFFF` / `#243D34` | 11,72:1 | Tombol primer |
| `#806329` / `#FBF7EF` | 5,26:1 | Aksen teks |
| `#93615E` / `#FBF7EF` | 4,78:1 | Pesan berlabel |
| `#85745D` / `#FFFFFF` | 4,51:1 | Batas input pada panel putih |

Hasil ini bukan klaim seluruh UI sudah lolos aksesibilitas. Kombinasi hover, disabled, foto, atau permukaan baru wajib dihitung kembali. Jangan menurunkan opacity teks dan berasumsi rasionya tetap sama. Teks di atas foto memakai bidang solid atau scrim yang diuji di seluruh area teks.

## 4. Tipografi

Usulan font: **Cormorant Garamond** untuk judul dan nama, **Source Sans 3** untuk body dan kontrol. Font harus diambil dari distribusi resmi berlisensi OFL dan di-host lokal dengan file lisensinya. Pilihan ini masih perlu diverifikasi saat pengambilan aset.

| Token | Ukuran usulan | Line height |
| --- | --- | --- |
| Nama pengantin | `clamp(2.75rem, 1.5rem + 5vw, 7rem)` | 1.08 |
| Judul bagian | `clamp(2rem, 1.4rem + 2vw, 3.75rem)` | 1.15 |
| Subjudul | `clamp(1.25rem, 1.1rem + 0.5vw, 1.75rem)` | 1.3 |
| Body | `1rem` sampai `1.125rem` | 1.6 |
| Label dan bantuan | Minimal `0.875rem` | 1.5 |

Gunakan fallback Georgia dan system sans. Font `swap`, subset latin, maksimal dua keluarga. Nama panjang harus membungkus alami, bukan dikecilkan sampai tak terbaca. Tidak menggunakan script tipis untuk informasi penting. Tanggal tidak diberi letter-spacing berlebihan.

## 5. Spacing dan grid

Skala jarak: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128 piksel, direpresentasikan sebagai rem. Jarak bagian di ponsel 48–64 piksel; desktop 80–128 piksel sesuai narasi. Jarak heading ke body lebih dekat daripada jarak antarbagian.

- Kontainer undangan: maksimum 1280 piksel, gutter responsif 16–48 piksel.
- Kontainer upload: maksimum 720 piksel agar keputusan tidak tersebar.
- Kontainer studio: maksimum 1200 piksel untuk preview dan panel kontrol.
- Panjang paragraf: sekitar 60–70 karakter.
- Foto selalu mempunyai dimensi intrinsik atau `aspect-ratio`.
- Ornamen dipotong hanya pada layer dekoratif, bukan dengan menyembunyikan overflow seluruh halaman.

## 6. Responsivitas

Breakpoint berikut adalah titik awal berdasarkan kebutuhan konten, bukan daftar perangkat. Ubah jika pengujian menunjukkan konten patah di titik lain.

| Rentang CSS viewport | Nama | Perilaku |
| --- | --- | --- |
| 320–479 px | XS / compact | Satu kolom, bunga pada tepi, tombol primer penuh, preview studio di atas kontrol |
| 480–767 px | SM | Satu kolom dengan gutter lebih lega; thumbnail dua kolom bila cukup |
| 768–1023 px | MD | Detail acara dua kolom; editor tetap bertumpuk dengan kontrol ringkas; galeri tiga kolom |
| 1024–1279 px | LG | Sampul melebar; studio preview dan kontrol berdampingan; galeri empat kolom |
| 1280–1919 px | XL | Konten dibatasi max-width; bunga dapat melebar di margin |
| ≥1920 px | 2XL / ultrawide | Teks tidak melebar tanpa batas; galeri maksimum enam kolom dengan ukuran minimum layak |

TV tidak cukup ditangani dengan memperbesar semua layout melalui media query. Sediakan rute **`/e/{slug}/display`** yang dipilih eksplisit untuk menampilkan QR besar, nama acara, dan slideshow foto approved. Pada TV 4K, browser dapat melaporkan CSS viewport 1920 piksel atau ukuran lain.

Implementasi reflow terbaru menggunakan container queries berbasis rem agar kolom dan navigasi juga menyesuaikan pembesaran teks, bukan hanya lebar layar. Gutter horizontal tidak ikut membesar sampai menghabiskan bidang konten. Galeri dapat menjadi satu kolom pada ruang sangat sempit, bingkai memakai auto-fit, dan dialog kamera memakai dua kolom pada landscape pendek. Teks yang merupakan bagian artwork mengikuti ukuran artwork; instruksi dan informasi acara di luar artwork tetap dapat diperbesar. Cakupan aktual dan hasil tes dicatat dalam [laporan responsivitas](RESPONSIVE-UI.md).

Mode display memiliki safe area sekitar 5%, jenis huruf besar yang diuji dari jarak venue, tombol jeda slideshow, tanpa musik autoplay, tanpa formulir upload. Album privat memerlukan session display dari admin, token pendek umur di cookie dan otorisasi server; kredensial tidak masuk QR publik. MVP display dapat menampilkan QR statis saja; slideshow baru aktif setelah pipeline approved tersedia.

Landscape pendek tidak memakai tinggi hero wajib. Gunakan `min-height` berbasis konten dan `svh/dvh` hanya bila perlu. Keyboard virtual tidak boleh menutupi tombol final. Uji 320, 390, 640, 768, 1024, 1440, 1920, 2560, dan 3840 piksel, ditambah ukuran di antara breakpoint.

## 7. Komposisi halaman

### Undangan

1. **Sampul:** nama sebagai fokus tunggal, tanggal, foto berbingkai gerbang, rangkaian bunga diagonal, satu tombol “Buka undangan”.
2. **Pasangan:** foto editorial dengan nama dan hubungan keluarga hanya jika datanya diberikan; data contoh ditandai.
3. **Acara:** jadwal dan lokasi dalam dua bidang informasi, bukan kartu marketing. Di ponsel urut berdasarkan waktu.
4. **Galeri:** foto dengan rasio konsisten dan lightbox; bukan masonry yang menyebabkan lompatan layout.
5. **Momen tamu:** penjelasan pendek, kuota, “Bagikan momen”, dan “Buat twibbon”.
6. **Penutup:** ucapan penyelenggara dan bunga yang mengulang motif sampul.

Navigasi mengikuti bagian yang benar-benar ada. Kutipan keagamaan, cerita pasangan, dan informasi keluarga tidak dibuat sebagai fakta tanpa materi pemilik.

### Upload momen

Header acara ringkas, penjelasan privasi, kuota browser dari server, pemilih foto, daftar preview dengan status per file, persetujuan, dan tombol pengiriman. Sesi anonim dibuat tanpa layar login, email, OTP, atau kode personal. Jelaskan “7 foto dari browser ini” tanpa menjanjikan identitas perangkat fisik. Tidak ada navbar marketing atau bunga di belakang field.

### Studio twibbon

Pilihan bingkai berlabel, preview besar, Buka kamera atau pemilih foto, kontrol crop, “Reset posisi”, “Unduh foto”, dan “Kirim ke album”. Preview bukan canvas kosong yang menyerupai hasil akhir; tampilkan instruksi sampai ada foto.

Kamera dibuka sebagai dialog native setelah tindakan pengguna, bukan saat halaman pertama dimuat. Pertahankan ivory/green dan judul serif, tetapi tanpa bunga menutupi live view. Kamera memakai rasio 4:5, mode cermin, pilihan sumber bila tersedia, Ambil foto, review, Gunakan foto, dan Ambil ulang. Close/Escape harus melepas track dan mengembalikan fokus. Jangan meminta mikrofon atau menyimpan foto otomatis. Jika ditolak, tidak didukung, atau bukan secure context, tampilkan alasan dan galeri sebagai alternatif. Lihat [laporan kamera](CAMERA-UI.md) untuk batas platform dan bukti uji.

### Perlengkapan acara

Rute `/e/{slug}/kit` menggabungkan pilihan poster A4, kartu meja A6 landscape, dan TV 16:9 dengan pratinjau dokumen nyata. Pada ponsel susun satu kolom, tablet kelompokkan pengaturan, desktop letakkan pengaturan di kiri dan dokumen di kanan. Radio memilih format dan fungsi QR. Origin dapat diubah untuk tes LAN tanpa mengklaim domain sudah aktif. QR hitam pada putih, quiet zone empat modul, bunga di luar modul, dan teks pada bidang solid. Ukuran cetak menggunakan mm; mode TV menggunakan fullscreen dengan tombol keluar. Lihat [laporan UI perlengkapan](EVENT-KIT-UI.md) untuk alasan terperinci dan hasil PDF.

## 8. Komponen dan perilaku

| Komponen | State dan aturan |
| --- | --- |
| Tombol primer | Default, hover ber-garis bawah/penekanan bentuk, pressed, loading berteks, disabled nyata; minimum 44 × 44 px, utama 48 px tinggi |
| Link | Tujuan nyata, teks spesifik, underline untuk link inline; link ikon tetap punya nama aksesibel |
| Input dan login admin | Label terlihat, hint, error terhubung dengan `aria-describedby`; tidak ada input email/OTP/login untuk upload tamu |
| Pemilih foto | Tombol file native; drag-and-drop opsional, bukan satu-satunya cara |
| Item upload | Thumbnail, nama aman, ukuran, progres, status tertulis, retry/hapus sesuai state |
| Kuota | Angka dari server, bedakan slot digunakan dan sedang diproses; bukan meter dekoratif |
| Frame picker | Radio group berlabel dengan thumbnail, selected indicator selain warna |
| Crop controls | Drag/pinch ditambah slider zoom dan tombol geser; reset mengembalikan crop awal |
| Dialog/lightbox | Focus trap, Escape, tombol tutup, kembalikan fokus pemicu |
| Music control | “Putar musik” / “Matikan musik”, `aria-pressed`, tidak mengganggu tombol utama |
| Album | Loading berteks, kosong, error dengan retry, pagination; skeleton hanya selama pemuatan nyata |

Seluruh kontrol native mempunyai pointer cursor ketika aktif, not-allowed ketika disabled, focus ring 3 px dengan offset dan kontras teruji. Aksi memakai button, navigasi memakai anchor. Jarak antar-target minimal 8 piksel sebagai aturan desain awal.

## 9. Animasi dan audio

| Interaksi | Durasi usulan | Tujuan |
| --- | --- | --- |
| Buka sampul | 700–1000 ms | Menandai transisi undangan tertutup ke konten |
| Kemunculan bagian | 250–400 ms, sekali | Membantu orientasi saat scroll tanpa menggerakkan semua elemen |
| Perubahan bingkai | 150–200 ms | Menegaskan template yang dipilih |
| Progres upload | Mengikuti progress nyata | Menjelaskan transfer, tidak memalsukan persentase |

Gunakan transform/opacity, bukan animasi layout berat. Tidak ada scroll hijacking atau parallax besar di ponsel. Pada `prefers-reduced-motion: reduce`, nonaktifkan gerakan dekoratif dan tampilkan konten langsung. Motion tidak boleh membuat elemen penting sementara tidak bisa diakses.

Musik terpisah dari pengaturan reduced motion: default diam sampai tindakan pengguna. Browser dapat menolak play meskipun pengguna membuka undangan; tangani promise play yang gagal dan tampilkan kontrol manual. Audio dihentikan saat pengguna memilih mati; jangan menyalakan ulang di pergantian halaman. Sumber dan hak musik mengikuti [dokumen aset](ASSETS-AND-QR.md).

## 10. Aksesibilitas, performa, dan pemeriksaan

- Dokumen `lang="id"`, judul unik, landmark, skip link, satu h1, hierarki heading runtut.
- Dekorasi floral `alt=""` dan tidak menerima fokus; foto informatif memakai alt sesuai konten.
- Tidak melarang zoom. Uji text resize 200% dan reflow pada lebar 320 CSS px, termasuk nama panjang dan pesan error.
- Empty/loading/error tersedia untuk album, kuota, daftar template, dan koneksi Drive.
- Status upload diumumkan dengan live region yang tidak membacakan setiap perubahan byte.
- Hero adalah image HTML dengan ukuran dan prioritas tinggi, bukan lazy background; gambar di bawah fold lazy load.
- Tidak ada script pihak ketiga render-blocking; editor dan audio dimuat ketika diperlukan.
- Tujuan budget awal: transfer halaman undangan pertama ≤1,5 MiB tanpa audio dan galeri lanjutan. Ukur di build nyata; belum teruji.
- Uji keyboard, touch, reduced motion, pembaca layar, Safari iOS, Chrome Android, desktop, dan browser TV sasaran jika tersedia.

### Gate spesifikasi

PASS untuk cakupan dokumen: arah dan dial dinyatakan, alasan keputusan dicatat, CTA spesifik, state dan breakpoint dirinci, token teks utama dihitung, data contoh harus ditandai, dan tidak ada aset atau klaim hasil tes yang dibuat-buat.

Di luar cakupan dokumen: build aplikasi, click-through per kontrol, kontras state/foto aktual, uji layar nyata, dan performa runtime. Semua wajib dilakukan saat implementasi; bukan PASS UI saat ini.

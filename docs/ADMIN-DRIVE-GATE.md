# Delivery gate panel admin C2

**PASS untuk kode dan cakupan pengujian yang dinyatakan. Bukan persetujuan rilis produksi.** Supabase/Secret Manager nyata belum dikonfigurasi; provider fixture tidak dianggap sebagai koneksi cloud yang telah aktif. Lihat [panduan admin](ADMIN-DRIVE.md).

Arah: panel tugas penyelenggara dalam Ivory Botanical, **ENERGY 1 / RHYTHM 2 / MOTION 1**. Form tenang mengikuti arahan formulir pada design system; dial sampul undangan tidak berubah.

## Click-through yang direkam

Semua skenario UI berikut diuji di Chromium, Firefox, dan WebKit. Pemeriksaan backend berbeda: memakai proses Next.js HTTP dan PostgreSQL asli dengan provider protokol lokal/mocked SDK. Tidak ada password/OTP akun nyata atau Google grant nyata dalam rekaman tes.

| Kontrol/state | Bukti |
| --- | --- |
| Layanan belum dikonfigurasi | `/admin` menampilkan Login belum tersedia, tanpa formulir login palsu; retry meminta `/api/admin/session` lagi |
| Form kosong | Validasi native mencegah request login |
| Email/password salah | POST login menghasilkan error; password dibersihkan dari field |
| Login fixture valid | POST login diikuti pembacaan status; tahap berganti ke penyiapan MFA, tidak langsung ke Drive |
| Tampilkan QR autentikator | POST enroll menghasilkan PNG data URI lokal berukuran 320 × 320; image optimizer tidak dipakai |
| Kunci manual | Summary native membuka/menutup kunci fixture; tidak ada unduhan/penyimpanan asset credential |
| OTP salah | POST verify menghasilkan alert; field kode dibersihkan, akses Drive tidak dibuka |
| OTP benar | Factor ID dan kode dikirim ke endpoint verify; status dibaca ulang sebelum menampilkan acara |
| Autentikator lama | Select berlabel dan submit Enter memakai factor terdaftar |
| Penugasan tidak ada | Akun belum mendapat acara ditampilkan; tombol periksa ulang memuat status server, tanpa memberi role |
| Hubungkan Drive | POST connect diikuti navigasi ke origin/path Google yang diizinkan; tujuan Google diintersep fixture |
| Query `drive=connected` | Tidak membuat status tersimpan saat respons sesi mengatakan belum dihubungkan |
| Secret manager belum dikonfigurasi | Alasan terlihat; connect disabled nyata, bukan tombol yang memberi success palsu |
| Acara kosong dan error reload | Penyebab/tindakan terlihat; retry memulihkan respons berikutnya |
| Putus koneksi | Dialog native dengan penjelasan dampak; Batal/Escape menutup dan mengembalikan fokus |
| Putus gagal | Error ada di dalam dialog, dapat difokuskan dan dibaca; dialog tidak pura-pura selesai |
| Putus berhasil | POST disconnect mengubah status server; UI menampilkan credential menunggu cleanup, fokus menuju tombol connect yang baru |
| Keluar | POST logout, status login kembali, QR/key dihapus dari state UI |
| Navigasi | Link demo menuju `/`; link privasi menuju halaman yang tersedia |
| Ukuran dan teks | Seluruh login/MFA/Drive/dialog diuji di 240, 280, 390, 768, 1024, 1920 CSS px dengan text resize 200%; tanpa overflow halaman/dialog |

39 tes browser lulus. Tidak ada exception `pageerror` pada alur yang diperiksa. Respons 401/503 sengaja diuji sebagai state aplikasi, bukan diklaim tidak pernah ada request gagal. Axe otomatis pada state yang diuji tidak melaporkan pelanggaran tag WCAG2/2.1 AA; ini bukan sertifikasi WCAG atau uji screen reader/HP fisik.

Perbaikan selama uji: track grid tetap yang meluber saat text resize diganti pecahan fleksibel, form tidak dipaksa setinggi kolom bantuan, pesan error dialog ditempatkan di dalam modal, dan fokus setelah disconnect menuju kontrol yang masih ada. Locator tes dibatasi ke main agar tidak salah menangkap route announcer Next.js.

## Hard gate

| Aturan | Status dan bukti |
| --- | --- |
| R-02 | PASS, copy baru tanpa em dash; pesan langsung menyebut login, MFA, konfigurasi dan cleanup |
| R-03 | PASS, 39 tes termasuk reflow enam lebar/200% text dan dialog; kontrol menggunakan minimum 44/48/50 px |
| R-17 | PASS, tidak ada statistik admin buatan; faktor/acara/status berasal dari DTO server; kuota demo tidak ditampilkan sebagai Drive usage |
| R-18 | PASS, tidak ada testimonial, avatar, atau identitas pengelola rekaan pada produk |
| R-23 | PASS, tidak membuat logo/foto/ornamen baru; QR MFA merupakan keluaran fungsional penyiapan autentikator yang diminta, bukan asset pemasaran |
| R-24 | PASS, navigasi hanya demo dan privasi; tidak menambahkan link acara backend yang UI publiknya belum tersedia |
| R-25 | PASS, checker menghitung ink/ivory 10,97:1, muted/ivory 5,82:1, white/ink 11,72:1, control border/white 4,51:1, white/hover 8,33:1, disabled text/background 5,35:1; axe state yang diuji tidak menemukan masalah kontras otomatis |
| R-26 | PASS, tabel click-through merekam request/navigasi/dialog dan perubahan status; tanpa provider terkonfigurasi UI menyatakan belum tersedia |
| R-27 | PASS, initial loading berteks, layanan unavailable, sesi login, MFA baru/lama, denied, acara kosong, koneksi belum ada/tersimpan dan error tercakup |
| R-28 | PASS, tidak menambah FAQ generik |
| R-32 | PASS, native form/select/summary/dialog, submit Enter, Escape dan return focus diuji; ring global 3 px dipertahankan |
| R-33 | PASS, perubahan UI langsung di TSX/CSS Module; tidak ada script patch source/style |
| R-34 | PASS, hanya tema terang kertas sesuai identitas; tidak ada toggle setengah jadi |
| R-35 | PASS, production build serta tes nyata dijalankan, bukti per kontrol tersedia di atas; fixture diberi batas klaim |
| R-36 | PASS, tidak menyebut login cloud/MFA nyata, credential tersimpan di akun produksi, upload, sertifikasi atau performa yang belum terverifikasi |
| R-37 | PASS, design system dibaca; pembacaan panel tugas dan dial dinyatakan sebelum UI dibuat |
| R-38 | PASS, data uji hanya di tes/artifact berlabel fixture, bukan data pelanggan di UI produk; status server bukan querystring yang dianggap sukses |
| R-39 | PASS, HTML root lang id, title unik, header/nav/main/footer, satu h1, label, alt QR/manual alternative, native controls, pointer/focus/hover/active/disabled |
| R-40 | PASS, QR mempunyai ukuran/aspect ratio; tanpa hero gambar atau script pihak ketiga, SDK Auth/Google tidak masuk client; CWV/Lighthouse tidak diukur atau diklaim |

## Purpose gate

| Aturan | Status dan alasan |
| --- | --- |
| R-01 | PASS, ivory untuk kertas dan hijau untuk aksi/keterbacaan; rose hanya batas error berteks |
| R-04 | PASS, tidak ada ikon/emoji dekoratif atau library ikon baru |
| R-06 | PASS, serif lokal menjaga identitas undangan, sans lokal untuk input dan instruksi |
| R-07 | PASS, latar kertas solid, tidak memakai grid teknis/dekorasi |
| R-08 | PASS, tidak menambahkan panah dekoratif pada tombol |
| R-09 | PASS, status berupa teks, tanpa badge atau dot yang seolah live |
| R-10 | PASS, tidak menggunakan glassmorphism |
| R-12 | PASS, hanya dialog memakai elevasi global untuk lapisan konfirmasi |
| R-13 | PASS, tanpa glow |
| R-14 | PASS, acara memakai daftar tugas dan status, bukan kartu fitur/nested boxes |
| R-19 | PASS, hanya feedback hover/pressed; reduced motion menonaktifkan transition, tanpa entrance/loop |
| R-22 | PASS, tanpa ilustrasi baru; form tidak dihias dengan bunga yang mengganggu field |

## Liveliness

| Pemeriksaan | Status dan bukti |
| --- | --- |
| Dial eksplisit | PASS, 1/2/1 untuk tugas pengelola, terpisah dari sampul 3/3/2 |
| Konsistensi | PASS, satu tahap autentikasi/tugas terlihat, desktop dua kolom bantuan lalu daftar koneksi; ponsel bertumpuk |
| Focal point | PASS, tombol login, verifikasi, atau koneksi mengikuti state; tanpa row KPI/chart pengalih perhatian |
| Whitespace | PASS, jarak intro, field, bantuan dan koneksi dibedakan; tinggi konten alami |
| Aksen | PASS, hijau tua hanya tindakan utama, rose error nyata; tanpa palet dashboard tambahan |
| Motif | PASS, judul serif, permukaan ivory, garis kertas dan pasangan font dari undangan |
| Design read | PASS, panel tugas penyelenggara dinyatakan sebelum implementasi dan dicatat di panduan ini |

## Craftsmanship dan quality locks

| Aturan | Status dan bukti |
| --- | --- |
| C-1 | PASS, alasan warna, font, struktur dan elevasi dicatat di purpose gate |
| C-2 | PASS, setiap kontrol tercatat pada click-through; fitur media yang belum ada tidak ditawarkan sebagai upload sukses |
| C-3 | PASS, hanya auth, MFA, penugasan dan koneksi; tidak ada sidebar scaffold, statistik atau feed buatan |
| C-4 | PASS untuk matriks otomatis, modal/error/fokus/resize diuji; keyboard virtual, screen reader dan perangkat fisik tetap belum diuji |
| C-5 | PASS, membedakan database/proses HTTP asli dari Auth/Google fixture dan aktivasi cloud yang masih menunggu konfigurasi |
| R-05 | PASS, komposisi mengikuti pekerjaan: intro singkat, form dengan bantuan, atau daftar koneksi; bukan pola landing marketing |
| R-11 | PASS, input radius ringan dan tombol persegi dari sistem; tidak semua elemen pill |
| R-15 | PASS, CTA Masuk ke panel, Tampilkan QR autentikator, Hubungkan Google Drive, Putuskan dari aplikasi dan Muat ulang status koneksi |
| R-16 | PASS, tidak memakai buzzword untuk klaim keamanan; konsekuensi cleanup dan batas konfigurasi dijelaskan |
| R-20 | PASS, typography/kertas botanical dipertahankan tanpa berubah menjadi dashboard generik |
| R-21 | PASS, tema terang mempunyai alasan identitas kertas dan keterbacaan; tidak ada dark mode palsu |
| R-29 | PASS, token inti ink/rose, ivory/white netral; tidak menambah palet baru |
| R-30 | PASS, tidak menyalin UI produk lain |
| R-31 | PASS, alasan utama tercatat; komentar source hanya menyebut constraint single-use code, commit ambigu, rekonsiliasi cloud, alias project Google dan aktor sistem CLI |

Bukti lokal berlabel fixture: `.artifacts/admin/fixture-login-desktop.png`, `fixture-drive-desktop.png`, `fixture-drive-mobile-text-200.png`; laporan browser `playwright-report/admin/`. Tidak ada screenshot atau trace akun Google/Supabase nyata yang dibuat.

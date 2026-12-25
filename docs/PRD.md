# PRD

Status: spesifikasi produk dan rekomendasi kebijakan produksi. Demo lokal sudah tersedia; [laporan demo](DEMO-STATUS.md) membedakan fitur yang benar-benar aktif dari persyaratan produksi yang belum selesai.

## 1. Masalah dan tujuan

Tamu sering menangkap momen yang tidak direkam fotografer resmi. Aplikasi ini menggabungkan undangan pernikahan, pengumpulan foto tamu, dan twibbon dalam satu pengalaman yang nyaman di ponsel. Foto yang disetujui terkumpul di satu album Google Drive milik penyelenggara, bersama foto resmi yang ditambahkan kemudian.

Tujuan produk:

- Menyajikan undangan floral yang mewah tanpa mengorbankan keterbacaan.
- Memudahkan tamu mengunggah foto lewat QR di lokasi acara.
- Membatasi kontribusi tamu maksimal 7 foto per acara.
- Menyediakan beberapa bingkai foto yang bisa diunduh atau dikirim ke album yang sama.
- Tetap berguna pada koneksi venue yang lambat dan ukuran layar dari ponsel kecil sampai TV.

Angka performa dan kapasitas dalam dokumen ini adalah target atau asumsi perencanaan, bukan hasil pengukuran.

## 2. Pengguna dan kewenangan

| Peran | Kewenangan |
| --- | --- |
| Pengunjung | Membaca undangan, melihat konten publik, memakai twibbon secara lokal |
| Tamu terverifikasi | Mengunggah dalam kuota, melihat status unggahan sendiri, mengakses album sesuai pengaturan |
| Admin penyelenggara | Mengelola acara, undangan tamu, moderasi, twibbon, QR, dan koneksi Drive |
| Fotografer resmi | Mengirim foto melalui admin; jika diberi akses Drive terpisah, akses itu di luar jalur upload tamu |

Admin harus punya akses berbasis peran per acara. Pengunjung tidak perlu login untuk membaca undangan atau mengunduh hasil twibbon.

## 3. Cakupan

### Demo pertama

- Satu acara contoh dengan penanda jelas “Demo undangan”, nama/tanggal/lokasi berlabel data contoh.
- Sampul, profil pengantin, detail acara, hitung mundur, galeri contoh, lokasi, bagian berbagi momen, dan penutup.
- Animasi pembukaan dan transisi bagian, dengan dukungan reduced motion.
- Kontrol musik yang dapat dinyalakan dan dimatikan setelah interaksi pengguna.
- Pemilihan beberapa foto, pratinjau, hapus pilihan, dan simulasi batas 7 foto.
- Tiga twibbon contoh, crop, geser, zoom, reset, ekspor PNG, dan pratinjau hasil.
- Dua QR untuk URL demo yang nyata setelah hosting tersedia.
- Status demo harus terlihat pada upload: “Mode demo. Foto tidak dikirim ke Google Drive.” Tidak boleh menampilkan keberhasilan Drive palsu.

### MVP produksi

Semua kemampuan demo, ditambah autentikasi tamu, undangan unik, kuota server, upload nyata, validasi gambar, moderasi, sinkronisasi Drive, dashboard admin, audit tindakan, dan kebijakan privasi.

### Di luar MVP

Video, GIF animasi, face recognition, filter AI, pembayaran, hadiah digital, marketplace template, RSVP, buku ucapan, dan aplikasi native. Fitur ini tidak dimasukkan sebagai tombol yang belum berfungsi.

## 4. Alur undangan

1. Pengunjung membuka `/e/{eventSlug}`.
2. Sampul menunjukkan identitas acara dan tombol “Buka undangan”. Konten penting tetap tersedia saat JavaScript gagal; animasi bukan syarat membaca.
3. Pengunjung membaca profil, jadwal, lokasi, dan galeri.
4. Tindakan tersedia sesuai konten: “Simpan jadwal”, “Buka lokasi”, “Bagikan momen”, dan “Buat twibbon”.
5. Musik hanya diputar sesudah interaksi dan jika browser mengizinkan. Jika ditolak, undangan tetap berfungsi.

Detail acara tidak boleh bergantung pada countdown. Waktu ditampilkan dengan zona waktu venue; tanggal contoh bukan tanggal acara nyata.

## 5. Alur QR berbagi momen

1. Tamu memindai QR “Bagikan momen” menuju `/q/{publicEventId}/moments`.
2. Halaman menjelaskan kuota, ukuran file, privasi, dan siapa yang bisa melihat foto.
3. Sebelum upload, tamu masuk dengan OTP email dan menautkan kode undangan unik. Satu kode merepresentasikan satu orang, bukan satu keluarga.
4. Server menampilkan kuota yang tersisa. Tamu memilih foto dari galeri atau kamera melalui pemilih file bawaan perangkat.
5. Aplikasi menampilkan pratinjau dan meminta persetujuan publikasi, tanpa checkbox tercentang otomatis.
6. Foto dikirim dengan progres per file. Tamu bisa mengulangi file yang gagal tanpa mengirim ulang file yang berhasil.
7. Status dibedakan: “Menunggu pemeriksaan”, “Sedang dikirim ke album”, dan “Tersimpan di Google Drive”.
8. Album diakses lewat “Lihat album pernikahan” sesuai kebijakan akses yang dipilih admin.

QR umum tidak membuktikan bahwa pemindai hadir di acara. Panitia menyediakan bantuan kode undangan di venue; mode walk-in hanya diterbitkan admin, tidak menyediakan pembuatan kuota baru tanpa batas.

## 6. Definisi kuota 7 foto

| Aturan | Perilaku |
| --- | --- |
| Ruang lingkup | Satu `guest_id` pada satu `event_id` |
| Foto biasa dan twibbon | Memakai kuota yang sama |
| Unduh twibbon lokal | Tidak memakai kuota |
| File sedang diunggah | Memesan slot sementara |
| Foto valid masuk antrean moderasi | Menggunakan slot permanen |
| Validasi gagal sebelum antrean | Slot dikembalikan |
| Foto ditolak moderator atau dihapus | Slot tetap terpakai, untuk menghindari upload berulang |
| Drive sementara gagal | Tidak menambah hitungan; file yang sama dicoba ulang |
| Dua tab/perangkat bersamaan | Server mengunci kuota dalam transaksi |
| Permintaan diulang karena jaringan | Idempotensi mencegah hitungan ganda |

Batas tidak cukup ditegakkan dengan cookie, localStorage, CAPTCHA, atau IP. OTP email saja juga tidak menjamin satu manusia hanya mempunyai satu akun. Kombinasi identitas dan kode undangan unik membatasi kuota per tamu terdaftar, tetapi tidak menjamin pencegahan orang memakai beberapa undangan yang diperolehnya. Kebijakan ini perlu dipahami dan disetujui.

Usulan input produksi: JPEG, PNG, dan WebP statis, maksimal 10 MiB per file dan 40 megapiksel terdekode. Normalisasi ke JPEG, sisi terpanjang maksimal 2560 piksel, hasil maksimal 3 MiB. HEIC/HEIF diberi pesan konversi yang jelas pada MVP; dukungan konversi server dipertimbangkan setelah pengujian codec dan perangkat. Atribut `accept` bukan pemeriksaan keamanan.

## 7. Alur QR twibbon

1. Tamu memindai QR “Buat twibbon” menuju `/q/{publicEventId}/twibbon`.
2. Tamu memilih satu dari tiga bingkai contoh.
3. Foto diproses di perangkat. Tidak ada upload otomatis saat memilih foto.
4. Crop awal mengikuti bingkai; tamu dapat menggeser, memperbesar, memperkecil, dan mengembalikan posisi. Tombol/slider tersedia sebagai alternatif drag dan pinch.
5. “Unduh foto” menghasilkan PNG 1080 × 1350 piksel. Beri instruksi simpan gambar jika browser seluler membuka pratinjau alih-alih mengunduh.
6. “Kirim ke album” meminta verifikasi, persetujuan, dan satu slot dari kuota yang sama. Hanya hasil komposit yang dikirim, bukan foto sumber sekaligus.

Jika kuota habis, download tetap tersedia. Pengiriman tidak otomatis terjadi setelah download.

## 8. Album Google Drive dan privasi

Satu folder album acara menampung foto tamu yang sudah disetujui dan foto resmi. Foto menunggu moderasi disimpan terpisah di storage privat, bukan di dalam folder Drive yang dibagikan.

Pilihan akses produksi:

- **Terbatas:** admin memberikan izin viewer kepada akun Google tamu. Semua tamu yang hendak membuka Drive harus mempunyai akun yang dapat menerima izin tersebut. Proses ini menambah pekerjaan admin dan tunduk pada kebijakan akun Google.
- **Siapa pun dengan tautan:** seluruh tamu bisa membuka album dengan mudah, tetapi tautan bisa diteruskan kepada orang di luar acara. Mode ini membutuhkan persetujuan eksplisit penyelenggara.

Usulan default: galeri aplikasi khusus tamu terverifikasi, dengan folder Drive tetap privat sampai kebijakan berbagi diputuskan. Ini berarti akses langsung Drive belum aktif, bukan menjanjikan semua tamu bisa membuka folder privat.

Jangan memberi tamu izin editor folder. Upload langsung lewat Drive tidak dapat dibatasi 7 foto oleh aplikasi.

Pengunggah harus memiliki hak membagikan fotonya. Sediakan kontak penyelenggara untuk permintaan penghapusan. Penyelenggara perlu meninjau foto anak dan foto sensitif. Penghapusan dari aplikasi tidak dapat menarik salinan yang sudah diunduh orang lain.

## 9. Keadaan dan pesan UI

| Kondisi | Pesan/tindakan |
| --- | --- |
| Album kosong | “Belum ada foto yang dibagikan.” |
| Kuota awal | “Anda dapat mengirim hingga 7 foto untuk acara ini.” |
| Contoh kuota | “4 dari 7 foto sudah digunakan.” Angka berasal dari server |
| Kuota habis | “Kuota 7 foto sudah terpakai. Anda masih bisa mengunduh twibbon.” |
| Koneksi putus | “Foto ini belum selesai dikirim. Coba lagi saat koneksi tersedia.” |
| File tidak didukung | “Gunakan foto JPG, PNG, atau WebP.” |
| Drive terputus | “Foto sudah diterima. Pengiriman ke album menunggu koneksi penyelenggara.” |
| Foto ditolak | “Foto tidak diterbitkan.” Alasan moderasi hanya untuk pemilik foto dan admin |
| Akses ditutup | “Waktu pengiriman foto sudah berakhir.” |

Jangan memakai status “Tersimpan di Google Drive” sebelum server mengonfirmasi file Drive.

## 10. Kebutuhan nonfungsional

- Layout mobile-first, minimal 320 CSS piksel hingga viewport TV 3840 piksel. Resolusi fisik layar tidak selalu sama dengan CSS viewport.
- Target WCAG 2.2 AA, diuji lewat keyboard, pembaca layar, kontras, zoom, dan alternatif gesture.
- Album privat tidak masuk cache publik atau metadata Open Graph.
- Jalur upload memiliki rate limit, batas ukuran, batas total acara, dan penutupan upload oleh admin.
- Target awal: LCP ≤ 2,5 detik, INP ≤ 200 ms, CLS ≤ 0,1 pada p75 setelah data lapangan tersedia. Belum diukur.
- Aplikasi tidak menjanjikan upload offline atau background sync di browser seluler. Status lokal dipakai untuk pemulihan UI, bukan otoritas kuota.

## 11. Kriteria penerimaan

- Semua halaman tetap terbaca pada small, medium, large, ultrawide, landscape pendek, dan TV; tidak ada scroll horizontal halaman.
- Upload kedelapan ditolak server, termasuk saat dua tab bersamaan dan saat akun berganti tetapi kode undangan tetap sama.
- Foto twibbon dan foto biasa mengurangi sumber kuota yang sama.
- Retry permintaan tidak menduplikasi slot atau membuat duplikasi Drive yang dibiarkan tanpa rekonsiliasi.
- File tidak valid, file terlalu besar, decompression bomb, dan ekstensi palsu ditolak sebelum publikasi.
- Foto yang menunggu moderasi tidak bisa dilihat tamu lain atau melalui folder album.
- Drive penuh, OAuth dicabut, dan kuota API habis menghasilkan status jujur dan notifikasi admin.
- Tiga twibbon dapat menghasilkan file nyata yang dapat dibuka; foto sumber tidak dikirim ketika hanya mengunduh.
- Dua QR menuju rute berbeda pada domain HTTPS nyata dan lolos scan dari hasil cetak.
- Musik bisa dimatikan, tidak menghalangi konten, dan memiliki sumber hak penggunaan terdokumentasi.

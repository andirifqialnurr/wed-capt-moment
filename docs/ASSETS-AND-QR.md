# Aset visual, musik, twibbon, dan QR

Status: rencana pengadaan awal. Aset dan QR lokal untuk demo sekarang tersedia; inventaris aktual serta batas verifikasi hak penggunaan ada di [laporan demo](DEMO-STATUS.md#aset-dan-hak-penggunaan). URL produksi dan QR siap cetak belum tersedia.

## 1. Kebijakan hak penggunaan

“Gratis” tidak selalu berarti tanpa hak cipta. Aplikasi menggunakan karya orisinal, public domain/CC0 yang terverifikasi, atau karya berlisensi yang mengizinkan penggunaan yang dimaksud. Simpan bukti lisensi per aset, bukan hanya tautan beranda penyedia.

Catatan aset minimal:

```text
asset_key:
jenis:
judul:
pembuat:
url_halaman_asli:
url_file:
lisensi_dan_versi:
bukti_lisensi:
tanggal_diperiksa:
atribusi_wajib:
izin_modifikasi:
izin_redistribusi_dalam_hasil_twibbon:
catatan_model_atau_property_release:
```

Tidak memakai gambar dari hasil pencarian hanya karena dapat diunduh. Tidak memakai watermark yang dipotong. Tidak menamai foto orang asing sebagai pasangan sebenarnya.

## 2. Foto demo

Kebutuhan awal: satu foto sampul pasangan, dua foto profil atau pengganti nonidentitas, empat sampai enam foto detail pernikahan/bunga, dan satu foto untuk uji crop twibbon.

Sumber kandidat:

- Wikimedia Commons: periksa lisensi setiap file, atribusi, dan status public domain di wilayah penggunaan.
- Openverse: alat pencarian, bukan pemberi lisensi. Verifikasi kembali pada halaman sumber.
- Unsplash atau Pexels: gunakan hanya jika lisensi aset dan batas penggunaannya sesuai. Ini bukan klaim aset tersebut bebas hak cipta.
- Foto milik pengguna: pilihan produksi yang diutamakan, dengan konfirmasi hak publikasi.

Jika izin penggunaan potret belum jelas, demo memakai foto bunga, cincin, venue, atau siluet nonidentifikasi. Label “Foto demo” tetap terlihat. Jangan mengasumsikan lisensi foto otomatis mencakup endorsement atau seluruh hak orang yang dipotret.

Unduh dan optimalkan secara lokal setelah verifikasi; jangan hotlink foto yang sewaktu-waktu berubah. Catat crop, output AVIF/WebP untuk halaman, dimensi, dan versi aset. Konten asli dipertahankan sesuai lisensi, tidak menghilangkan atribusi yang diwajibkan.

## 3. Bunga dan ornamen

Arah dari brief sudah mengizinkan tema penuh bunga. Usulan membuat ilustrasi floral orisinal atau menggunakan ilustrasi public domain/CC0 yang diperiksa satu per satu.

Paket minimal:

| Aset | Fungsi |
| --- | --- |
| Bouquet diagonal kiri atas | Identitas sampul |
| Bouquet diagonal kanan bawah | Penyeimbang komposisi |
| Ranting kecil | Pemisah bagian tanpa mengulang bouquet penuh |
| Gerbang botanical | Bingkai foto dan hubungan visual dengan twibbon |
| Ornamen penutup | Mengulang motif sampul pada akhir undangan |

Gunakan aset dekorasi teroptimasi, tanpa skrip SVG. SVG internal bisa dipakai untuk halaman setelah sanitasi; frame editor diekspor sebagai PNG transparan agar canvas lintas browser lebih mudah diuji. Ornamen tidak boleh menutupi label, foto wajah, atau tombol.

## 4. Tiga contoh twibbon

Semua template memakai ekspor **1080 × 1350 piksel**, rasio 4:5, PNG transparan sebagai overlay, dan asset version tetap. Nama berikut adalah nama template usulan, bukan merek pihak lain.

| Template | Komposisi | Ruang foto |
| --- | --- | --- |
| Ivory Garden | Bunga padat pada dua sudut diagonal, garis emas kusam, footer ivory | Area tengah luas dengan ruang aman wajah |
| Rose Arch | Bukaan gerbang lengkung, rose pada sisi bawah, dedaunan mengikuti tepi | Potret vertikal dengan fokus wajah di tengah atas |
| Botanical Classic | Border dedaunan tipis di sisi, bouquet bawah lebih lebat, teks acara kecil | Foto pasangan atau grup kecil, bukaan lebih lebar |

Nama pengantin/tanggal baru masuk frame setelah data disetujui. Pada demo gunakan label data contoh. Teks dan ornamen berada di luar safe area wajah. Preview menampilkan hasil yang sama dengan file ekspor, bukan komposisi lain.

Pipeline lokal: baca file melalui object URL, terapkan orientasi, hitung crop berdasarkan koordinat ternormalisasi, gambar foto ke canvas, gambar overlay berlisensi, lalu `toBlob` PNG. Batasi ukuran decode dan jangan membuat canvas mengikuti resolusi sumber tanpa batas. Revoke object URL saat tidak dipakai.

Font dan overlay di-host pada origin yang sama atau memiliki CORS yang tepat agar canvas tidak tainted. Tunggu font selesai dimuat sebelum ekspor teks. Upload hasil mengikuti jalur validasi server yang sama dan dinormalisasi untuk Drive, sedangkan unduhan lokal tetap PNG.

Jika browser tidak mampu mendekode foto, tampilkan pesan konversi/ukuran; jangan diam-diam mengirim sumber ke server. Materi frame harus mengizinkan distribusi di hasil unduhan tamu.

## 5. Musik

Arah musik: instrumental orisinal yang tenang, piano dan string ringan, tanpa vokal, sekitar 70–85 BPM, sekitar 90–150 detik. Ini brief suasana, bukan permintaan meniru melodi atau bagian lagu tertentu.

Urutan pengadaan:

1. Buat musik orisinal melalui Sound bila tool tersedia pada tahap implementasi. Catat alat, tanggal, serta ketentuan hak penggunaan hasilnya.
2. Jika tool tidak tersedia, komposisi orisinal langsung secara programatis dapat dipakai, tanpa merekonstruksi lagu yang dilindungi.
3. Alternatif: pengguna memberikan rekaman yang berhak digunakan atau materi dari pustaka terotorisasi yang sudah terhubung. Bukti hak komposisi dan rekaman harus jelas.

Jangan mengambil lagu komersial dari internet. Jangan menganggap komposisi lama otomatis membebaskan rekaman atau aransemen modern. Tidak ada judul lagu tertentu yang sudah dipilih atau file audio yang sudah dibuat pada tahap ini.

Audio disajikan dari aset lokal/CDN yang dikelola, tidak melalui embed streaming pihak ketiga. Muat ketika dibutuhkan, sediakan pause dan volume bila diperlukan, dan jangan memasukkan audio ke hasil twibbon. Undangan tetap berfungsi jika audio belum tersedia atau gagal diputar; kontrol yang belum memiliki file tidak ditampilkan sebagai tombol palsu.

## 6. Dua QR yang dibutuhkan

Istilah teknis yang digunakan adalah QR code dua dimensi, bukan barcode satu dimensi.

| QR | Label cetak | URL tujuan |
| --- | --- | --- |
| QR 1 | Bagikan momen | `https://{domain}/q/{publicEventId}/moments` |
| QR 2 | Buat twibbon | `https://{domain}/q/{publicEventId}/twibbon` |

`{domain}` dan `{publicEventId}` adalah placeholder, bukan URL siap dipindai. Gambar QR final baru dibuat setelah domain dan acara tersedia. QR demo boleh dibuat lebih awal jika menuju deployment demo yang aktif dan diberi label “Demo”. QR localhost tidak diserahkan sebagai QR siap pakai di venue.

Handler rute QR mengarahkan ke rute aplikasi yang benar, hanya pada domain allowlist. Jangan menerima parameter URL bebas yang dapat menjadi open redirect. Gunakan redirect nonpermanen bila tujuan perlu diperbarui; URL QR yang dicetak tidak berubah ketika judul/slug undangan berubah.

QR bersifat publik dan dapat difoto ulang. Tidak memuat token undangan personal, session admin, OAuth credential, atau akses display privat. Pemindaian tidak meminta izin kamera browser karena pemindaian dilakukan oleh aplikasi kamera ponsel. Situs tidak perlu membuat scanner sendiri untuk alur ini.

### Spesifikasi produksi dan cetak

- QR hitam pada putih solid, tanpa gradient, tanpa bunga di dalam modul, tanpa logo yang menutupi data.
- Quiet zone minimal empat modul di semua sisi.
- Koreksi kesalahan M sebagai awal, Q jika kondisi cetak menuntut dan hasil scan diuji ulang. Kepadatan QR mengikuti panjang URL.
- Ekspor SVG untuk cetak dan PNG resolusi tinggi; nama file menyertakan event dan fungsi.
- Awal ukuran cetak kartu meja sekitar 40–50 mm, lalu validasi dari jarak dan pencahayaan pemakaian. Poster butuh QR lebih besar; angka ini bukan jaminan scan.
- Cetak teks label dan URL pendek sebagai fallback di bawah masing-masing QR. Jangan mengandalkan warna untuk membedakannya.
- Pada TV, tampilkan QR besar pada bidang putih, tidak dianimasikan, tidak berotasi bersama slideshow.

### Pengujian sebelum dicetak massal

1. Decode hasil PNG dan SVG, cocokkan string URL persis.
2. Scan dari kamera iOS dan Android menuju deployment HTTPS yang aktif.
3. Pastikan kedua QR membuka fungsi berbeda pada event yang sama.
4. Uji hasil cetak ukuran sebenarnya, pantulan cahaya, jarak meja, dan layar TV venue.
5. Uji QR tanpa login tamu: cookie baru/tersedia/dihapus, dua QR pada browser yang sama, browser lain, acara tutup, dan URL acara tidak ditemukan. Dua fungsi harus berbagi kuota bila sesi browser sama.
6. Jangan mengganti domain/path yang sudah dicetak tanpa menjaga redirect lama.

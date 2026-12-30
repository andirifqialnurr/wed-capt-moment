# Komponen media server

## Task: validasi dan normalisasi

`src/server/media/normalize.ts` menerima bytes, bukan URL/path pengguna. Sharp adalah dependency runtime untuk worker berikutnya. Batas tetap: input 10 MiB, decode 40 megapiksel, gambar JPEG/PNG/WebP statis, sisi hasil maksimal 2560 px, JPEG maksimal 3 MiB, thumbnail maksimal 480 px dan 1 MiB. MIME harus cocok dengan signature dan format decoder. APNG control chunk serta multiple pages/delay ditolak. Orientasi EXIF diterapkan, lalu output di-encode ulang tanpa mempertahankan metadata input. Transparansi diratakan ke putih.

Percobaan kompresi dibatasi tiga kombinasi resolusi/quality. Decoder dan encoder memakai timeout Sharp sepuluh detik per operasi, bukan jaminan total waktu atau batas memori proses. Isolasi proses, watchdog dan lease worker tetap diperlukan saat pipeline disambungkan. Error decoder disanitasi, tidak mengembalikan stack atau isi input.

`bun run test:media`: 13 tes normalisasi lulus, mencakup ketiga format, resize, EXIF/orientasi, ukuran, signature/MIME palsu, data terpotong, marker APNG dan input di atas batas piksel. Fixture dibuat lokal dengan Sharp, bukan mengambil foto eksternal. Build/typecheck/lint juga diperiksa sebelum commit.

## Task: adapter storage privat lokal

`src/server/media/storage.ts` hanya menerima konfigurasi HTTP loopback dalam `BACKEND_ENV=local`, bukan fallback produksi. Credential service-role hanya digunakan server/skrip; tidak diberikan ke browser. Adapter memeriksa keberadaan dua bucket private dan batas file, membatasi key ke pasangan UUID upload/generasi, menulis dengan `upsert: false`, dan hanya mengembalikan referensi output setelah kedua penulisan berhasil. Key tidak memakai nama file pengguna.

Pembacaan menggunakan signed URL 30 detik yang hanya dipakai di server, memeriksa origin/path hasil SDK, menolak redirect, memakai timeout dan membatasi stream sesuai jenis file (10/3/1 MiB). URL/token serta respons mentah provider tidak masuk pesan error. Penghapusan hanya menerima key dengan pola yang sama. Tidak ada route guest baru yang mengekspos service-role atau operasi ini.

`bun run test:media`: total 25 tes (13 normalisasi + 12 adapter). Kasus adapter meliputi key/path tidak valid, konfigurasi remote/production ditolak, upload immutable, bucket public ditolak, sanitasi error, origin signed URL, stream terlalu besar dan penghapusan terarah.

`bun run local:verify:media` juga lulus pada Supabase Storage Docker yang nyata: input PNG disimpan/dibaca kembali, normalisasi server menghasilkan JPEG/thumbnail, kedua output disimpan dan dibandingkan byte-nya, metadata hasil diperiksa, overwrite ditolak dan akses anonim ditolak. Seluruh object uji dibersihkan. Tidak membutuhkan port 3020 kosong dan tidak menghentikan aplikasi lokal.

Penulisan dua object belum merupakan transaksi dengan database. Jika salah satu operasi gagal/ack hilang, object privat parsial mungkin tertinggal. Adapter tidak menghapus secara membabi buta atau menyatakan metadata commit berhasil; lease, idempotensi, rekonsiliasi orphan serta commit kuota atomik harus dibuat pada integrasi worker berikutnya. Pemeriksaan bucket bukan perlindungan terhadap operator storage yang sengaja mengubah policy sesudah pemeriksaan.

Scoped gate PASS untuk backend dan laporan ini: tes/probe dijalankan, hasil fixture dibedakan dari storage nyata, tidak ada klaim upload tamu/Drive, serta tidak ada perubahan UI atau aset.

**Batas:** modul belum terhubung ke endpoint upload tamu atau ledger kuota. Keberhasilan normalisasi bukan bukti file tersimpan, dimoderasi atau masuk Drive. UI demo tidak berubah. Tidak ada tambahan musik/aset visual atau klaim performa yang belum diukur.

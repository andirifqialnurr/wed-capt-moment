# Komponen media server

## Task: validasi dan normalisasi

`src/server/media/normalize.ts` menerima bytes, bukan URL/path pengguna. Sharp adalah dependency runtime untuk worker berikutnya. Batas tetap: input 10 MiB, decode 40 megapiksel, gambar JPEG/PNG/WebP statis, sisi hasil maksimal 2560 px, JPEG maksimal 3 MiB, thumbnail maksimal 480 px dan 1 MiB. MIME harus cocok dengan signature dan format decoder. APNG control chunk serta multiple pages/delay ditolak. Orientasi EXIF diterapkan, lalu output di-encode ulang tanpa mempertahankan metadata input. Transparansi diratakan ke putih.

Percobaan kompresi dibatasi tiga kombinasi resolusi/quality. Decoder dan encoder memakai timeout Sharp sepuluh detik per operasi, bukan jaminan total waktu atau batas memori proses. Isolasi proses, watchdog dan lease worker tetap diperlukan saat pipeline disambungkan. Error decoder disanitasi, tidak mengembalikan stack atau isi input.

`bun run test:media`: 13 tes normalisasi lulus, mencakup ketiga format, resize, EXIF/orientasi, ukuran, signature/MIME palsu, data terpotong, marker APNG dan input di atas batas piksel. Fixture dibuat lokal dengan Sharp, bukan mengambil foto eksternal. Build/typecheck/lint juga diperiksa sebelum commit.

**Batas:** modul belum terhubung ke endpoint upload tamu atau ledger kuota. Keberhasilan normalisasi bukan bukti file tersimpan, dimoderasi atau masuk Drive. UI demo tidak berubah. Tidak ada tambahan musik/aset visual atau klaim performa yang belum diukur.

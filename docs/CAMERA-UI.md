# Kamera langsung untuk twibbon

## Perilaku yang ditambahkan

Di `/e/alya-raka/twibbon`, tombol **Buka kamera** meminta akses kamera setelah ditekan. Kamera tidak diaktifkan otomatis ketika pengunjung membuka undangan atau studio.

Alur: pilih bingkai, Buka kamera, izinkan browser, Ambil foto, tinjau, lalu Gunakan foto atau Ambil ulang. Foto terpilih masuk ke editor yang sama dengan foto galeri, sehingga crop/zoom, bingkai, ekspor PNG, dan simpan album tetap menggunakan alur yang sudah ada.

- Pratinjau dan foto hasil capture memakai crop tengah 4:5, 1080 × 1350 untuk hasil capture.
- Mode cermin berlaku pada live view dan foto yang diambil.
- Ganti kamera berputar melalui sumber video yang dilaporkan browser; tombol dinonaktifkan jika tidak ada alternatif.
- Tidak meminta mikrofon, tidak memakai MediaRecorder, tidak menyimpan video/audio, dan tidak mengirim stream ke server.
- Kamera berhenti setelah foto diambil, saat close/Escape, route ditinggalkan, atau dokumen tersembunyi. Hasil izin yang baru selesai setelah dialog ditutup langsung dihentikan.
- Foto tinjauan dibuang saat ditutup/ambil ulang. Memilih Gunakan foto hanya memasukkannya ke editor, bukan mengunggah atau menyimpannya ke album.
- Kuota album tidak berkurang karena membuka kamera, mengambil ulang, atau mengunduh twibbon. Kuota hanya terpakai saat hasil disimpan ke album demo.
- Pilihan galeri tetap tersedia pada kondisi normal maupun gagal kamera.

## HTTPS dan izin

Browser memerlukan secure context: **HTTPS yang dipercaya browser atau localhost**. Alamat IP LAN melalui HTTP tetap dapat dipakai untuk tes undangan/galeri/QR, tetapi kamera langsung tidak tersedia. Pesan UI menjelaskan batas ini tanpa menyuruh pengguna mematikan keamanan browser.

`Permissions-Policy` diubah menjadi `camera=(self), microphone=(), geolocation=()`. Kamera dibatasi ke origin sendiri, tetapi tetap memerlukan izin pengguna. Kebijakan perlu berlaku pada dokumen awal, bukan hanya respons halaman twibbon: navigasi client Next.js dari undangan mempertahankan kebijakan dokumen awal. Aplikasi hanya memanggil kamera dari tombol studio; halaman lain tidak meminta kamera.

Pilihan perangkat kamera hanya dipakai di memori untuk memilih sumber pengambilan foto. Tidak disimpan bersama kuota, tidak dikirim ke server, dan tidak dipakai sebagai fingerprint/identitas tamu.

## File implementasi

- `src/components/camera-capture.tsx`: dialog, state, izin, ganti kamera, capture/review, dan cleanup.
- `src/lib/camera.ts`: constraints video tanpa audio, pesan error, stop tracks, crop dan capture JPEG lokal.
- `src/components/twibbon-studio.tsx`: hasil kamera masuk melalui jalur validasi/editor yang sama dengan foto galeri.
- `next.config.ts`: Permissions-Policy yang kompatibel dengan navigasi client.
- `src/app/globals.css`: dialog responsif dan ruang media 4:5, placeholder dapat membesar pada text resize.
- `src/app/privasi/page.tsx`: pemberitahuan kamera dan pemrosesan lokal.

## Verifikasi

Typecheck, lint, unit test, production build, dan suite browser dijalankan dengan Bun. Hasil keseluruhan terbaru: **29 unit test, 41 tes Playwright Chromium, dan 90 tes responsif lintas Chromium/Firefox/WebKit lulus**. Rincian perluasan pengujian ada di [laporan responsivitas](RESPONSIVE-UI.md).

Test kamera memakai kamera virtual Chromium dan izin browser test yang terisolasi, bukan kamera fisik pengguna. Tidak mengklaim Safari/iOS/Android atau hardware kamera nyata sudah diuji.

| Alur | Bukti |
| --- | --- |
| Buka studio | Tidak ada request kamera sampai tombol Buka kamera ditekan |
| Navigasi dari undangan | Kamera berfungsi setelah navigasi client; header dokumen awal mengizinkan self, mikrofon tetap diblokir |
| Live view | Video berjalan dengan dimensi nyata, audio tracks kosong dan constraints `audio: false` |
| Mode cermin | Checkbox mengubah kelas mirror; fungsi capture menerapkan transform pada output |
| Ambil foto | Gambar review tersedia dan semua track sebelumnya berstatus ended |
| Ambil ulang | Stream baru berjalan, foto tinjauan sebelumnya dibuang |
| Gunakan foto | Dialog tertutup, editor aktif, kuota album tetap 7 sebelum simpan |
| Ekspor | PNG nyata dengan metadata 1080 × 1350; tidak ada request POST/PUT/PATCH foto |
| Ganti sumber | Device ID pada stream baru berbeda dan stream sebelumnya berhenti |
| Close/Escape | Dialog tertutup, track ended, fokus kembali ke tombol pembuka |
| Pindah route | Track dilepas setelah kembali ke undangan |
| Izin terlambat | Stream yang selesai setelah close langsung dihentikan dan dialog tidak terbuka kembali |
| Izin ditolak/tidak ada kamera/kamera sibuk | Pesan sesuai, retry tersedia, galeri dapat dipilih dan tetap menghasilkan twibbon |
| API tidak tersedia | Pesan browser tidak mendukung dan galeri sebagai alternatif |
| HTTP tidak aman | Tidak memanggil kamera; pesan HTTPS/localhost tampil |
| Halaman tersembunyi/track terputus | Track berhenti dan kamera tidak dinyalakan kembali tanpa tindakan pengguna |
| Aksesibilitas | Axe live/review pada lebar 320, 390, 768, 1440 tidak menemukan pelanggaran otomatis pada tag yang diuji |
| Text resize | Live view dan error placeholder diperiksa pada 320 px dengan teks 200%; tidak ada overflow horizontal dialog atau placeholder |
| Landscape pendek | Capture/review pada 568 × 320 dan 844 × 390, teks 100%/200%, pratinjau tetap terlihat penuh dan hasil dapat dipakai |
| Fokus WebKit | Close/Escape mengembalikan fokus pembuka secara eksplisit, termasuk saat klik mouse tidak memberi fokus native pada tombol |
| Inspeksi visual | Screenshot desktop, mobile, review dan izin ditolak menggunakan pola kamera virtual; console/page error kosong |

Pengujian memakai port 3010 agar tidak mematikan dev server pengguna pada port 3000:

```bash
bun run typecheck
bun run lint
bun run test
bun run build
PLAYWRIGHT_PORT=3010 bun run test:e2e
```

Port tersebut dapat diganti melalui `PLAYWRIGHT_PORT`. Tes tidak meminta kamera fisik atau mengubah album browser pengguna.

## Scoped delivery gate

PASS untuk penambahan komponen kamera. UI lain tidak didesain ulang; [gate demo](DEMO-STATUS.md) dan [gate perlengkapan](EVENT-KIT-UI.md) tetap menjadi acuan di luar perubahan ini.

| Aturan terkait | Status dan bukti |
| --- | --- |
| R-02, R-15, R-16 | PASS, copy baru tanpa em dash/buzzword, tindakan spesifik Buka kamera/Ambil foto/Gunakan foto |
| R-03 | PASS, live/review pada empat lebar dan text resize 200%, kontrol minimal 44 px, dialog dapat discroll pada layar pendek |
| R-04, R-06, R-11, R-12, R-20, R-29, R-31 | PASS, ikon kamera/reset/check menyatakan tindakan; token dan serif mengikuti undangan, bayangan hanya lapisan modal, tidak menambah palet/ornamen baru |
| R-19 | PASS, tidak ada animasi dekoratif loop; live view dimulai atas permintaan dan dapat dihentikan dengan capture/close |
| R-23, R-36, R-38 | PASS, fitur diminta pemilik; foto berasal dari kamera pengguna yang berizin; uji memakai pola virtual, tidak mengklaim kamera fisik/Drive sudah teruji |
| R-25 | PASS, warna mengikuti token yang sudah dihitung, teks tidak di atas video, axe tidak menemukan pelanggaran otomatis pada live/review |
| R-26, R-27 | PASS, capture menghasilkan file nyata; loading, review, unsupported, insecure context dan error berperilaku sesuai label |
| R-32, R-39 | PASS, dialog native, Escape/close/focus diuji, checkbox berlabel, button native, capture tanpa mikrofon dan cleanup teruji |
| R-35 | PASS, build dan suite browser dijalankan; 41 tes Chromium dan 90 tes responsif, dengan bukti alur di atas |
| R-40 | PASS, video/gambar berdimensi/aspect ratio, tidak ada script pihak ketiga tambahan; placeholder error dapat mengalir tanpa memotong teks |
| C-1 sampai C-5 | PASS dalam cakupan demo, alasan desain dicatat, galeri tidak dihapus, batas HTTPS dan hardware diungkapkan, tidak ada keberhasilan upload palsu |

Di luar penambahan awal kamera, perubahan reflow shell/navigasi/undangan, pratinjau cetak, dan kompatibilitas penyimpanan demo dicatat dalam [audit responsivitas](RESPONSIVE-UI.md). Aset floral/musik tidak diubah. Kebijakan sesi/kuota server dan integrasi Drive tetap belum diimplementasikan.

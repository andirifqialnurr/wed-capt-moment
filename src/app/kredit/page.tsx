import type { Metadata } from "next";
import { Header, Footer } from "@/components/site-shell";

export const metadata: Metadata = { title: "Kredit aset" };
const assets = [
  { id: "1024993", name: "Pasangan di pantai", file: "couple.jpg" },
  { id: "265947", name: "Meja perayaan", file: "celebration.jpg" },
  { id: "931177", name: "Bunga ranunculus", file: "flowers.jpg" },
  { id: "1444442", name: "Tangan dalam pernikahan", file: "together.jpg" },
];
export default function CreditsPage() {
  return <><Header/><main id="main" className="prose-page container"><span className="eyebrow">DI BALIK UNDANGAN</span><h1>Dibuat dengan<br/><em>sumber yang jelas.</em></h1><h2>Foto demo</h2><p>Foto ilustrasi di-host lokal dan bersumber dari Pexels. Foto berlisensi bukan berarti tanpa hak cipta atau public domain. Potret yang terlihat bukan Alya dan Raka, serta tidak menyiratkan dukungan pemilik foto terhadap aplikasi ini.</p><ul>{assets.map(asset => <li key={asset.id}><a href={`https://www.pexels.com/photo/${asset.id}/`} target="_blank" rel="noopener noreferrer">{asset.name} · Pexels #{asset.id}</a><span className="small-note"> /demo/{asset.file}</span></li>)}</ul><p><a href="https://www.pexels.com/license/" target="_blank" rel="noopener noreferrer">Ketentuan lisensi Pexels</a>. Halaman lisensi dan detail aset memblokir akses otomatis pada sesi pengadaan ini. Peninjauan manual lisensi, identitas fotografer, serta hak potret diperlukan sebelum rilis produksi. Foto contoh dapat diganti dengan foto milik penyelenggara.</p><h2>Ilustrasi dan twibbon</h2><p>Bouquet botanical pada sampul dan tiga bingkai twibbon dibuat secara orisinal untuk demo ini menggunakan SVG dan canvas. Tidak diambil dari template undangan pihak lain.</p><h2>Musik</h2><p>“Garden Light”, komposisi instrumental ambient orisinal berdurasi 96 detik. Dibuat untuk demo ini melalui sintesis piano dan pad secara programatis, tanpa mengambil rekaman atau merekonstruksi lagu pihak lain. Sumber pembuatannya ada di scripts/create-original-audio.py.</p><h2>Tipografi</h2><p>Cormorant Garamond dan Source Sans 3 dari distribusi Google Fonts, menggunakan SIL Open Font License. Font di-host lokal.</p><ul><li><a href="/fonts/Cormorant-OFL.txt">Lisensi Cormorant Garamond</a></li><li><a href="/fonts/SourceSans3-OFL.txt">Lisensi Source Sans 3</a></li></ul><h2>QR</h2><p>QR dibuat secara lokal dengan library qrcode. Tidak menggunakan short-link atau layanan pelacakan QR pihak ketiga.</p></main><Footer/></>;
}

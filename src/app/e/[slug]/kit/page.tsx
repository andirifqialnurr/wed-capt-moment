import type { Metadata } from "next";
import Link from "next/link";
import { Header, Footer } from "@/components/site-shell";
import { EventKit } from "@/components/event-kit";
import { event, getSiteOrigin } from "@/lib/event";
import "./kit.css";

export const metadata: Metadata = { title: "Perlengkapan acara" };

export default function EventKitPage() {
  return <div className="kit-page"><div className="kit-chrome"><Header active="kit"/></div><main id="main" className="kit-main"><div className="kit-heading container no-print"><div><Link href={event.base} className="text-link">Kembali ke undangan</Link><span className="eyebrow">UNTUK MENYAMBUT TAMU ANDA</span><h1>Siapkan harinya.<br/><em>Sisakan ruang untuk kenangan.</em></h1></div><div className="kit-heading-note"><p>Sepasang QR untuk pintu masuk, meja tamu, atau layar venue. Pilih formatnya, lihat hasilnya, lalu cetak.</p><span className="small-note">Halaman perlengkapan versi demo, belum dashboard admin. Tidak mengubah izin upload atau menghubungkan Google Drive.</span></div></div><EventKit initialOrigin={getSiteOrigin()}/></main><div className="kit-chrome"><Footer/></div></div>;
}

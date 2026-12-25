import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { Header, Footer } from "@/components/site-shell";
import { PrintButton } from "@/components/qr-actions";
import { Icon } from "@/components/icon";
import { event, getSiteOrigin, qrTarget } from "@/lib/event";

export const metadata: Metadata = { title: "Dua QR acara" };
export default async function DisplayPage() {
  const origin = getSiteOrigin();
  const local = !origin.startsWith("https://") || ["localhost", "127.0.0.1"].includes(new URL(origin).hostname);
  const cards = await Promise.all((["moments", "twibbon"] as const).map(async action => ({ action, url: qrTarget(action), image: await QRCode.toDataURL(qrTarget(action), { margin: 4, width: 600, errorCorrectionLevel: "M" }) })));
  return <div className="display-page"><div className="no-print"><Header/></div><main id="main" className="display-main container"><div className="workspace-heading"><span className="eyebrow">ALYA & RAKA · DEMO UNDANGAN</span><h1>Satu hari bahagia.<br/><em>Dua cara menyimpannya.</em></h1><p>Pindai untuk berbagi foto atau membuat bingkai kenangan.</p></div>{local && <aside className="demo-notice qr-warning no-print"><span className="demo-label">QR LOKAL</span><p>QR saat ini menuju <strong>{origin}</strong>. Alamat localhost tidak bisa dibuka dari ponsel lain. Atur NEXT_PUBLIC_SITE_URL ke domain HTTPS atau alamat LAN yang dapat dijangkau, lalu jalankan ulang aplikasi sebelum mencetak.</p></aside>}<div className="qr-grid">{cards.map((card, i) => <section className="qr-card" key={card.action}><span className="eyebrow">{i === 0 ? "DARI KAMERA ANDA" : "UNTUK DIBAWA PULANG"}</span><h2>{i === 0 ? "Bagikan momen" : "Buat twibbon"}</h2><img src={card.image} width="600" height="600" alt={`QR ${i === 0 ? "berbagi momen" : "studio twibbon"} menuju ${card.url}`}/><p>{i === 0 ? "Hingga 7 foto untuk satu hari penuh kenangan." : "Pilih bingkai floral, tambahkan foto, lalu unduh."}</p><a className="qr-url" href={card.url}>{card.url}</a><div className="button-row no-print"><a className="button button-outline" href={`/api/qr/${card.action}`} download><Icon name="download" size={16}/> PNG</a><a className="text-button" href={`/api/qr/${card.action}?format=svg`} download>Unduh SVG</a></div></section>)}</div><div className="display-actions no-print"><PrintButton/><Link href={event.base} className="text-link">Kembali ke undangan</Link></div><p className="small-note centered">Demo: foto hanya tersimpan di browser masing-masing. Belum terhubung ke Google Drive.</p></main><div className="no-print"><Footer/></div></div>;
}

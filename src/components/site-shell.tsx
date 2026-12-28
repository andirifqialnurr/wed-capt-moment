import Link from "next/link";
import { event } from "@/lib/event";
import { Icon } from "./icon";

export function Header({ active = "invitation" }: { active?: "invitation" | "moments" | "twibbon" | "album" | "kit" }) {
  const links = [
    { href: event.base, label: "Undangan", key: "invitation" },
    { href: `${event.base}/album`, label: "Album kenangan", key: "album" },
    { href: `${event.base}/twibbon`, label: "Studio twibbon", key: "twibbon" },
    { href: `${event.base}/kit`, label: "Perlengkapan", key: "kit" },
  ];
  return <>
    <div className="demo-strip">DEMO UNDANGAN <span>Nama, tanggal, lokasi, dan foto adalah contoh.</span></div>
    <header className="site-header container">
      <Link href={event.base} className="wordmark" aria-label="Alya dan Raka, halaman undangan">A<span>&</span>R<i aria-hidden="true"><Icon name="flower" size={23}/></i></Link>
      <nav className="desktop-nav" aria-label="Navigasi utama">{links.map(link => <Link key={link.key} href={link.href} aria-current={active === link.key ? "page" : undefined}>{link.label}</Link>)}</nav>
      <Link href={`${event.base}/moments`} className="button button-small header-action"><Icon name="camera" size={17}/> Bagikan momen</Link>
      <details className="mobile-menu"><summary><Icon name="menu"/> Menu</summary><nav aria-label="Navigasi ponsel">{links.map(link => <Link key={link.key} href={link.href} aria-current={active === link.key ? "page" : undefined}>{link.label}</Link>)}<Link href={`${event.base}/moments`}>Bagikan momen</Link></nav></details>
    </header>
  </>;
}

export function Footer() {
  return <footer className="site-footer container"><Link href={event.base} className="footer-name">Alya <em>&</em> Raka</Link><p>Sebuah hari. Begitu banyak kenangan.</p><nav aria-label="Informasi"><Link href="/privasi">Privasi & mode demo</Link><Link href="/kredit">Kredit aset</Link><Link href={`${event.base}/kit`}>Cetak QR acara</Link><Link href={`${event.base}/display`}>QR layar venue</Link></nav><small>Ivory Botanical · Contoh undangan digital</small></footer>;
}

export function DemoNotice({ compact = false }: { compact?: boolean }) {
  return <aside className={`demo-notice ${compact ? "compact" : ""}`}><span className="demo-label">MODE DEMO</span><p>{compact ? "Foto hanya tersimpan di browser ini, bukan di Google Drive." : "Coba alurnya tanpa mengirim foto ke mana pun. Foto disimpan di browser ini. Google Drive dan kuota server belum terhubung. Tamu tidak perlu login."}</p></aside>;
}

export function Floral({ className = "" }: { className?: string }) {
  return <img className={`floral ${className}`} src="/florals/bouquet.svg" alt="" width="600" height="800" draggable="false"/>;
}

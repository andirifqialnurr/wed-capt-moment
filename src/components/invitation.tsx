"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { event, photos } from "@/lib/event";
import { Floral } from "./site-shell";
import { Icon } from "./icon";

export function InvitationHero() {
  const [opened, setOpened] = useState(false);
  return <section className={`hero container ${opened ? "is-open" : ""}`} aria-labelledby="hero-title">
    <div className="hero-copy"><div className="eyebrow"><span className="fine-line"/> THE WEDDING OF</div><h1 id="hero-title">Alya <span className="ampersand">&</span><br/><span className="groom-name">Raka</span></h1><p className="hero-description">Dua hati, satu cerita.<br/>Dan sebuah hari yang ingin kami bagi bersama Anda.</p><div className="hero-date"><span>20</span><div>JUNI 2027<small>Minggu · Bogor, Jawa Barat</small></div></div><a href="#pasangan" className="button hero-cta" onClick={() => setOpened(true)}><Icon name="flower" size={18}/>{opened ? "Lihat undangan" : "Buka undangan"}</a><p className="hero-footnote">Dengan bahagia, kami mengundang Anda.</p></div>
    <div className="hero-art"><div className="arch-outline"/><div className="hero-photo"><img src="/demo/couple.jpg" alt={photos[0].alt} width="1400" height="934" fetchPriority="high"/><div className="photo-caption" aria-hidden="true">a little closer to forever</div></div><Floral className="hero-floral-left"/><Floral className="hero-floral-right"/><div className="art-stamp" aria-hidden="true"><span>A <i>&</i> R</span><small>20 . 06 . 27</small></div><span className="photo-demo-label">FOTO DEMO</span></div>
    <a href="#pasangan" className="scroll-note">Sebuah awal yang indah <span aria-hidden="true">↓</span></a>
  </section>;
}

export function Countdown() {
  const [remaining, setRemaining] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setRemaining(Math.max(0, new Date(event.date).getTime() - Date.now()));
    const timer = setInterval(update, 1000);
    const first = setTimeout(update, 0);
    return () => { clearInterval(timer); clearTimeout(first); };
  }, []);
  const seconds = remaining === null ? null : Math.floor(remaining / 1000);
  const numbers = seconds === null ? [null, null, null, null] : [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
  return <div className="countdown" aria-label="Hitung mundur menuju tanggal acara contoh">{["Hari", "Jam", "Menit", "Detik"].map((label, i) => <div key={label}><span>{numbers[i] === null ? "··" : String(numbers[i]).padStart(2, "0")}</span><small>{label}</small></div>)}</div>;
}

export function Gallery({ full = false }: { full?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState(0);
  const [failed, setFailed] = useState(false);
  function open(index: number) { setSelected(index); setFailed(false); dialog.current?.showModal(); }
  return <>
    <div className={`editorial-gallery ${full ? "full" : ""}`}>{photos.map((photo, index) => <button className={`gallery-photo photo-${index}`} key={photo.src} onClick={() => open(index)} aria-label={`Perbesar foto demo: ${photo.label}`}><img src={photo.src} alt={photo.alt} width="900" height="1100" loading="lazy"/><span>{photo.label}<Icon name="plus" size={18}/></span></button>)}</div>
    <dialog ref={dialog} className="lightbox" aria-labelledby="lightbox-title" onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}><div className="lightbox-top"><h2 id="lightbox-title">{photos[selected].label} <small>Foto demo</small></h2><button className="icon-button" aria-label="Tutup foto" onClick={() => dialog.current?.close()}><Icon name="close"/></button></div>{failed ? <p role="alert">Foto gagal dimuat. Tutup dan coba lagi.</p> : <img src={photos[selected].src} alt={photos[selected].alt} width="1400" height="1100" onError={() => setFailed(true)}/>}<div className="lightbox-bottom"><button className="text-button" onClick={() => { setSelected((selected + photos.length - 1) % photos.length); setFailed(false); }}>Sebelumnya</button><span>{selected + 1} / {photos.length}</span><button className="text-button" onClick={() => { setSelected((selected + 1) % photos.length); setFailed(false); }}>Berikutnya</button></div></dialog>
  </>;
}

export function InvitationSections() {
  return <>
    <section id="pasangan" className="couple-section container section-space"><div className="section-kicker"><span>01</span> AWAL CERITA</div><div className="couple-layout"><div className="couple-portrait"><img src="/demo/together.jpg" alt={photos[3].alt} width="900" height="600" loading="lazy"/><span className="vertical-caption">TOGETHER, WITH YOU</span></div><div className="couple-copy"><p className="eyebrow">DENGAN PENUH RASA SYUKUR</p><h2>Yang sederhana,<br/><em>menjadi selamanya.</em></h2><p>Kami ingin merayakan awal perjalanan ini bersama orang-orang yang berarti. Kehadiran dan doa Anda akan menjadi bagian yang kami kenang.</p><div className="couple-names"><div><h3>Alya</h3><span>Mempelai wanita · contoh</span></div><i>&</i><div><h3>Raka</h3><span>Mempelai pria · contoh</span></div></div><p className="small-note">Identitas pasangan dan seluruh detail acara pada undangan ini merupakan data demo.</p></div></div></section>
    <section id="acara" className="occasion-section section-space"><div className="container"><div className="occasion-heading"><div><div className="section-kicker"><span>02</span> HARI BAHAGIA</div><h2>Catat harinya.<br/><em>Jadilah bagian ceritanya.</em></h2></div><Countdown/></div><div className="occasion-details"><div className="date-panel"><span className="eyebrow">MINGGU</span><span className="large-day">20</span><span className="month">Juni 2027</span><span className="small-note">Waktu Indonesia Barat</span><a href="/api/calendar" className="button button-outline" download="alya-raka-demo.ics"><Icon name="calendar" size={18}/> Simpan jadwal</a></div><div className="schedule-panel"><div className="schedule-item"><span className="schedule-number">I.</span><div><h3>Akad nikah</h3><p>10.00 – 11.00 WIB</p><span>Awal dari sebuah janji.</span></div></div><div className="schedule-item"><span className="schedule-number">II.</span><div><h3>Resepsi</h3><p>12.00 – 15.00 WIB</p><span>Merayakan cinta bersama Anda.</span></div></div></div><div className="venue-panel"><Icon name="pin" size={26}/><h3>Kebun Raya Bogor</h3><p>Bogor, Jawa Barat</p><p className="small-note">Lokasi contoh, bukan acara yang benar-benar diselenggarakan.</p><a href={event.mapsUrl} target="_blank" rel="noopener noreferrer" className="text-link">Buka lokasi di Google Maps <Icon name="arrow" size={16}/></a></div></div></div></section>
    <section id="galeri" className="gallery-section container section-space"><div className="section-heading-row"><div><div className="section-kicker"><span>03</span> SEPOTONG KENANGAN</div><h2>Beberapa detik.<br/><em>Begitu banyak rasa.</em></h2></div><p>Hal-hal kecil yang membuat<br/>sebuah cerita terasa begitu berarti.<br/><span className="small-note">Kumpulan foto contoh berlisensi.</span></p></div><Gallery/></section>
    <section className="moments-invite"><div className="container moments-invite-inner"><Floral className="moments-floral"/><div className="moments-intro"><span className="eyebrow">DARI SUDUT PANDANG ANDA</span><h2>Ada momen yang hanya<br/><em>Anda yang melihatnya.</em></h2><p>Senyum spontan, pelukan hangat, atau tawa yang terlewat. Bantu kami menyimpan hari ini lewat foto-foto Anda.</p><Link href={`${event.base}/moments`} className="button"><Icon name="camera"/> Bagikan momen Anda</Link><span className="small-note">Hingga 7 foto per browser per acara · Tanpa login · Demo</span></div><Link href={`${event.base}/twibbon`} className="twibbon-invite"><div className="mini-twibbon" aria-hidden="true"><img src="/demo/flowers.jpg" alt="" width="240" height="300" loading="lazy"/><span>Alya <i>&</i> Raka<small>20 . 06 . 2027</small></span></div><div><span className="eyebrow">SATU BINGKAI, SATU CERITA</span><h3>Kenangan yang<br/>bisa Anda bawa pulang.</h3><span className="text-link">Buat twibbon Anda <Icon name="arrow" size={16}/></span></div></Link></div></section>
    <section className="closing-section container section-space"><Icon name="flower" size={32}/><p>Kehadiran Anda adalah bagian terindah<br/>dari perayaan kami.</p><h2>Sampai bertemu,<br/><em>Alya & Raka</em></h2><span className="eyebrow">20 JUNI 2027 · BOGOR</span></section>
  </>;
}

"use client";
import Link from "next/link";
import { event } from "@/lib/event";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main id="main" className="empty-state not-found"><span className="eyebrow">HALAMAN BELUM BISA DIBUKA</span><h1>Sebentar,<br/><em>mari coba kembali.</em></h1><p>Ada gangguan saat memuat halaman. Foto yang sudah tersimpan di browser tidak dihapus.</p><div className="button-row"><button className="button" onClick={reset}>Coba kembali</button><Link href={event.base} className="button button-outline">Ke undangan</Link></div></main>;
}

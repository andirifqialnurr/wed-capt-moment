import type { Metadata } from "next";
import Link from "next/link";
import { Header, Footer, DemoNotice } from "@/components/site-shell";
import { TwibbonStudio } from "@/components/twibbon-studio";
import { event } from "@/lib/event";

export const metadata: Metadata = { title: "Studio twibbon" };
export default function TwibbonPage() {
  return <><Header active="twibbon"/><main id="main" className="workspace-main studio-main"><div className="workspace-heading container"><Link href={event.base} className="back-link">Kembali ke undangan</Link><span className="eyebrow">STUDIO TWIBBON</span><h1>Foto Anda.<br/><em>Sentuhan hari bahagia.</em></h1><p>Pilih bingkai, ambil foto langsung atau pilih dari galeri, lalu bawa pulang kenangannya.<br/>Bisa diunduh tanpa login dan tanpa memakai kuota foto.</p></div><div className="studio-container"><DemoNotice compact/><TwibbonStudio/></div></main><Footer/></>;
}

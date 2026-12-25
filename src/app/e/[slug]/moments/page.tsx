import type { Metadata } from "next";
import Link from "next/link";
import { Header, Footer, DemoNotice } from "@/components/site-shell";
import { PhotoUpload } from "@/components/photo-upload";
import { Icon } from "@/components/icon";
import { event } from "@/lib/event";

export const metadata: Metadata = { title: "Bagikan momen" };
export default function MomentsPage() {
  return <><Header active="moments"/><main id="main" className="workspace-main"><div className="workspace-heading container"><Link href={event.base} className="back-link">Kembali ke undangan</Link><span className="eyebrow">DARI KAMERA ANDA, UNTUK KENANGAN KAMI</span><h1>Momen kecil.<br/><em>Kenangan selamanya.</em></h1><p>Ada senyum yang luput dari lensa fotografer.<br/>Bantu kami menyimpannya lewat sudut pandang Anda.</p></div><div className="upload-container"><DemoNotice/><PhotoUpload/><aside className="upload-tip"><Icon name="flower" size={24}/><div><h2>Satu bingkai untuk hari ini.</h2><p>Buat foto Anda lebih berkesan dengan bingkai floral.</p><Link href={`${event.base}/twibbon`} className="text-link">Buka studio twibbon <Icon name="arrow" size={16}/></Link></div></aside></div></main><Footer/></>;
}

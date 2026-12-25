import type { Metadata } from "next";
import { Header, Footer, DemoNotice } from "@/components/site-shell";
import { DemoAlbum } from "@/components/demo-album";

export const metadata: Metadata = { title: "Album kenangan" };
export default function AlbumPage() {
  return <><Header active="album"/><main id="main" className="workspace-main"><div className="workspace-heading container"><span className="eyebrow">SATU HARI, BANYAK SUDUT PANDANG</span><h1>Hari ini,<br/><em>lewat mata Anda.</em></h1><p>Tempat cerita-cerita kecil berkumpul.<br/>Foto dan twibbon Anda, dalam satu album demo.</p></div><div className="container album-container"><DemoNotice/><DemoAlbum/></div></main><Footer/></>;
}

import Link from "next/link";
import { Header, Footer } from "@/components/site-shell";
import { event } from "@/lib/event";
export default function NotFound() {
  return <><Header/><main id="main" className="empty-state not-found"><span className="eyebrow">404 · HALAMAN TIDAK DITEMUKAN</span><h1>Sepertinya Anda<br/><em>melewatkan jalannya.</em></h1><p>Undangan atau halaman ini tidak tersedia.</p><Link href={event.base} className="button">Buka undangan demo</Link></main><Footer/></>;
}

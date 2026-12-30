import type { Metadata } from "next";
import Link from "next/link";
import { AdminConsole } from "@/components/admin-console";
import styles from "./admin.module.css";

export const metadata: Metadata = { title: { absolute: "Pengelola acara | Wed Cap Moment" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminPage() {
  return <div className={styles.shell}>
    <header className={styles.header}>
      <Link className={styles.brand} href="/">Wed Cap Moment</Link>
      <nav aria-label="Navigasi pengelola"><Link className="text-link" href="/">Lihat demo undangan</Link></nav>
    </header>
    <main id="main" className={styles.main}>
      <div className={styles.intro}>
        <h1>Pengelola acara</h1>
        <p>Hubungkan Drive milik penyelenggara. Tamu tetap membagikan momen tanpa akun Google.</p>
      </div>
      <AdminConsole />
    </main>
    <footer className={styles.footer}><span>Area khusus pengelola undangan.</span><Link className="text-link" href="/privasi">Privasi & penyimpanan</Link></footer>
  </div>;
}

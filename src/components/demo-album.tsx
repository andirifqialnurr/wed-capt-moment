"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { type DemoPhoto, resetDemoPhotos } from "@/lib/demo-store";
import { downloadBlob } from "@/lib/images";
import { useDemoAlbum } from "@/lib/use-demo-album";
import { event } from "@/lib/event";
import { Gallery } from "./invitation";
import { Icon } from "./icon";

function BlobImage({ photo }: { photo: DemoPhoto }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(photo.blob);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  return <img ref={ref} alt={`Foto demo lokal: ${photo.name}`} width={photo.width} height={photo.height}/>;
}

export function DemoAlbum() {
  const { photos, loading, error, refresh } = useDemoAlbum();
  const [tab, setTab] = useState("guests");
  const [selected, setSelected] = useState<DemoPhoto | null>(null);
  const [resetError, setResetError] = useState("");
  const [resetting, setResetting] = useState(false);
  const lightbox = useRef<HTMLDialogElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  async function reset() {
    setResetting(true); setResetError("");
    try { await resetDemoPhotos(); confirm.current?.close(); refresh(); }
    catch (reason) { setResetError(reason instanceof Error ? reason.message : "Album belum berhasil direset."); }
    finally { setResetting(false); }
  }
  return <div className="album-content"><div className="album-toolbar"><div className="segmented" role="group" aria-label="Pilih isi album"><button aria-pressed={tab === "guests"} onClick={() => setTab("guests")}>Momen Anda {!loading && <span>{photos.length}</span>}</button><button aria-pressed={tab === "examples"} onClick={() => setTab("examples")}>Foto contoh</button></div><Link href={`${event.base}/moments`} className="button button-small"><Icon name="plus" size={17}/> Tambah foto</Link></div>
    {tab === "examples" ? <Gallery full/> : loading ? <div className="empty-state" role="status"><Icon name="image" size={32}/><h2>Membuka album lokal…</h2><p>Foto dibaca dari penyimpanan browser ini.</p></div> : error ? <div className="empty-state" role="alert"><h2>Album belum bisa dibuka.</h2><p>{error}</p><button className="button" onClick={refresh}>Coba lagi</button></div> : photos.length === 0 ? <div className="empty-state"><div className="empty-ornament"><Icon name="camera" size={36}/></div><h2>Halaman pertamanya<br/><em>menunggu cerita Anda.</em></h2><p>Belum ada foto di browser ini. Bagikan momen pertama Anda, atau buat kenangan dengan bingkai floral.</p><div className="button-row"><Link href={`${event.base}/moments`} className="button">Pilih foto pertama</Link><Link href={`${event.base}/twibbon`} className="button button-outline">Buat twibbon</Link></div></div> : <><div className="guest-gallery">{photos.map(photo => <button className="guest-photo" key={photo.id} onClick={() => { setSelected(photo); lightbox.current?.showModal(); }} aria-label={`Buka ${photo.name}`}><BlobImage photo={photo}/><span>{photo.source === "twibbon" ? "Twibbon" : "Momen Anda"}<Icon name="plus" size={16}/></span></button>)}</div><div className="album-reset"><p>Album demo ini hanya ada di browser Anda. Menghapus data browser juga menghapus foto di sini.</p><button className="text-button" onClick={() => confirm.current?.showModal()}>Reset album & kuota demo</button></div></>}
    <dialog ref={lightbox} className="lightbox" aria-labelledby="local-photo-title" onClick={e => { if (e.target === e.currentTarget) lightbox.current?.close(); }}><div className="lightbox-top"><h2 id="local-photo-title">Momen Anda <small>Hanya di browser ini</small></h2><button className="icon-button" aria-label="Tutup momen" onClick={() => lightbox.current?.close()}><Icon name="close"/></button></div>{selected && <BlobImage photo={selected}/>}<div className="lightbox-bottom"><p>Foto demo lokal</p><button className="text-button" onClick={() => { if (selected) downloadBlob(selected.blob, "kenangan-demo.jpg"); }}><Icon name="download" size={17}/> Unduh foto</button></div></dialog>
    <dialog ref={confirm} className="confirm-dialog" aria-labelledby="reset-title"><h2 id="reset-title">Mulai demo dari awal?</h2><p>Semua foto lokal di browser ini akan dihapus dan kuota kembali menjadi 7. Tindakan ini tidak bisa dibatalkan.</p>{resetError && <p role="alert" className="error-box">{resetError}</p>}<div className="button-row"><button className="button button-outline" disabled={resetting} onClick={() => confirm.current?.close()}>Batal</button><button className="button" disabled={resetting} onClick={reset}>{resetting ? "Menghapus…" : "Hapus & reset demo"}</button></div></dialog>
  </div>;
}

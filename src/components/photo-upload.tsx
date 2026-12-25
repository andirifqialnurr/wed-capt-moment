"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { event } from "@/lib/event";
import { PHOTO_LIMIT, saveDemoPhotos } from "@/lib/demo-store";
import { preparePhoto, validateImageFile } from "@/lib/images";
import { useDemoAlbum } from "@/lib/use-demo-album";
import { Icon } from "./icon";

type Selection = { id: string; file: File; url: string };
export function PhotoUpload() {
  const { photos, loading, error: storeError, refresh } = useDemoAlbum();
  const [selection, setSelection] = useState<Selection[]>([]);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const urls = useRef(new Set<string>());
  const lock = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const remaining = Math.max(0, PHOTO_LIMIT - photos.length);
  useEffect(() => { const created = urls.current; return () => created.forEach(url => URL.revokeObjectURL(url)); }, []);

  function select(files: FileList | File[] | null) {
    if (!files || busy) return;
    setError(""); setStatus("");
    const incoming = Array.from(files);
    const invalid = incoming.map(file => validateImageFile(file)).find(Boolean);
    if (invalid) { setError(invalid); return; }
    if (selection.length + incoming.length > remaining) { setError(`Sisa kuota demo ${remaining} foto. Pilih paling banyak ${Math.max(0, remaining - selection.length)} foto lagi.`); return; }
    const next = incoming.map(file => { const url = URL.createObjectURL(file); urls.current.add(url); return { id: crypto.randomUUID(), file, url }; });
    setSelection(current => [...current, ...next]);
  }
  function remove(id: string) {
    const removed = selection.find(photo => photo.id === id);
    if (removed) { URL.revokeObjectURL(removed.url); urls.current.delete(removed.url); }
    setSelection(current => current.filter(photo => photo.id !== id));
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current || !selection.length || !consent) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const prepared = [];
      for (let i = 0; i < selection.length; i++) {
        setStatus(`Menyiapkan foto ${i + 1} dari ${selection.length} di perangkat Anda…`);
        const item = selection[i];
        const result = await preparePhoto(item.file);
        prepared.push({ id: crypto.randomUUID(), ...result, name: item.file.name, source: "camera" as const, createdAt: new Date().toISOString() });
      }
      await saveDemoPhotos(prepared);
      selection.forEach(item => { URL.revokeObjectURL(item.url); urls.current.delete(item.url); });
      setSelection([]); setConsent(false);
      setStatus(`${prepared.length} foto tersimpan di album demo browser ini. Tidak dikirim ke Google Drive.`);
      refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Foto belum tersimpan. Silakan coba lagi."); setStatus(""); refresh(); }
    finally { setBusy(false); lock.current = false; }
  }
  return <form onSubmit={submit} className="upload-form">
    <div className="quota-heading"><div><h2>Foto pilihan Anda</h2><p>{loading ? "Memuat kuota demo…" : `${photos.length} dari 7 foto sudah digunakan`}</p></div><span className="quota-count">{loading ? "··" : remaining}<small>tersisa</small></span></div>
    <div className="quota-track" aria-hidden="true">{Array.from({ length: 7 }, (_, index) => <span key={index} className={index < photos.length ? "used" : index < photos.length + selection.length ? "selected" : ""}/>)}</div>
    {storeError && <div className="error-box" role="alert">{storeError} <button type="button" className="text-button" onClick={refresh}>Coba lagi</button></div>}
    <div className={`upload-zone ${dragging ? "dragging" : ""}`} onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={e => { e.preventDefault(); setDragging(false); if (!loading && !storeError) select(e.dataTransfer.files); }}>
      <span className="upload-symbol"><Icon name="camera" size={32}/></span><h3>{remaining === 0 ? "Terima kasih untuk 7 kenangannya." : "Simpan cerita dari kamera Anda."}</h3><p>{remaining === 0 ? "Kuota demo sudah penuh. Anda masih bisa membuat dan mengunduh twibbon." : "Pilih dari galeri, atau letakkan foto di sini."}</p>
      <input ref={input} id="moment-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple className="visually-hidden" tabIndex={-1} disabled={busy || loading || !!storeError || remaining <= selection.length} onChange={e => { select(e.target.files); e.target.value = ""; }}/>
      <label htmlFor="moment-photos" className="visually-hidden">Pilih foto momen</label><button type="button" className="button button-outline" onClick={() => input.current?.click()} disabled={busy || loading || !!storeError || remaining <= selection.length}><Icon name="plus" size={18}/> Pilih foto</button><span className="small-note">JPG, PNG, WebP · Maks. 10 MiB per foto · Foto statis</span>
    </div>
    {selection.length > 0 && <div className="selected-photos">{selection.map(item => <div className="selected-photo" key={item.id}><img src={item.url} alt={`Pratinjau ${item.file.name}`} width="160" height="160"/><div><span>{item.file.name}</span><small>{(item.file.size / 1024 / 1024).toFixed(1)} MiB · Belum disimpan</small></div><button type="button" className="icon-button" aria-label={`Hapus pilihan ${item.file.name}`} onClick={() => remove(item.id)} disabled={busy}><Icon name="close" size={18}/></button></div>)}</div>}
    <label className="consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={busy}/><span>Saya memiliki izin membagikan foto ini dan memahami bahwa pada demo, foto hanya disimpan di browser saya. <Link href="/privasi">Baca privasi.</Link></span></label>
    {error && <p className="error-box" role="alert">{error}</p>}{status && <p className={busy ? "status-box" : "success-box"} role="status">{!busy && <Icon name="check" size={18}/>} {status}</p>}
    <button className="button submit-button" type="submit" disabled={!selection.length || !consent || busy || loading || !!storeError}><Icon name="camera" size={18}/>{busy ? "Menyimpan di perangkat…" : `Simpan ${selection.length || "pilihan"} foto ke demo`}</button><p className="small-note centered">Bukan upload produksi. Batas demo berlaku pada browser ini saja.</p>
    <Link className="text-link centered-link" href={`${event.base}/album`}>Lihat album demo <Icon name="arrow" size={16}/></Link>
  </form>;
}

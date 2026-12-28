"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { templates, drawTwibbon, type TemplateId } from "@/lib/twibbon";
import { canvasBlob, downloadBlob, loadImage, preparePhoto, readImage } from "@/lib/images";
import { PHOTO_LIMIT, saveDemoPhotos } from "@/lib/demo-store";
import { useDemoAlbum } from "@/lib/use-demo-album";
import { event } from "@/lib/event";
import { Icon } from "./icon";
import { CameraCapture } from "./camera-capture";

export function TwibbonStudio() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const photoUrl = useRef<string | null>(null);
  const selectionRequest = useRef(0);
  const exportLock = useRef(false);
  const drag = useRef<{ x: number; y: number; originalX: number; originalY: number } | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [template, setTemplate] = useState<TemplateId>("ivory");
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [ready, setReady] = useState(false);
  const [renderVersion, setRenderVersion] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [renderError, setRenderError] = useState("");
  const [status, setStatus] = useState("");
  const [consent, setConsent] = useState(false);
  const { photos, loading, error: storeError, refresh } = useDemoAlbum();
  const remaining = Math.max(0, PHOTO_LIMIT - photos.length);

  useEffect(() => () => { selectionRequest.current++; if (photoUrl.current) URL.revokeObjectURL(photoUrl.current); }, []);
  useEffect(() => {
    let active = true;
    Promise.all([loadImage("/florals/bouquet.svg"), document.fonts.ready]).then(([bouquet]) => {
      if (!active || !canvas.current) return;
      const ctx = canvas.current.getContext("2d");
      if (!ctx) throw new Error("Canvas tidak tersedia di browser ini.");
      drawTwibbon(ctx, image, bouquet, template, zoom, x, y);
      setReady(true); setRenderError("");
    }).catch(reason => { if (active) { setReady(false); setRenderError(reason instanceof Error ? reason.message : "Bingkai gagal dimuat."); } });
    return () => { active = false; };
  }, [image, template, zoom, x, y, renderVersion]);

  function reset() { setZoom(1); setX(50); setY(50); setReady(false); setRenderVersion(value => value + 1); setStatus(""); }
  async function select(file?: File) {
    if (!file) return false;
    const request = ++selectionRequest.current;
    setBusy("Membaca foto…"); setError(""); setStatus("");
    try {
      const result = await readImage(file);
      if (request !== selectionRequest.current) { URL.revokeObjectURL(result.url); return false; }
      if (photoUrl.current) URL.revokeObjectURL(photoUrl.current);
      photoUrl.current = result.url; setImage(result.image); reset();
      return true;
    } catch (reason) { if (request === selectionRequest.current) setError(reason instanceof Error ? reason.message : "Foto tidak dapat dibaca."); return false; }
    finally { if (request === selectionRequest.current) setBusy(""); }
  }
  async function useExample() {
    setError("");
    try { const response = await fetch("/demo/couple.jpg"); if (!response.ok) throw new Error("Foto contoh gagal dimuat."); await select(new File([await response.blob()], "foto-contoh.jpg", { type: "image/jpeg" })); }
    catch { setError("Foto contoh gagal dimuat. Anda bisa memilih foto sendiri."); }
  }
  async function exportPhoto(save: boolean) {
    if (!canvas.current || !image || !ready || exportLock.current || (save && !consent)) return;
    exportLock.current = true; setBusy(save ? "Menyimpan twibbon…" : "Membuat PNG…"); setError(""); setStatus("");
    try {
      const blob = await canvasBlob(canvas.current);
      if (save) {
        const result = await preparePhoto(new File([blob], "twibbon.png", { type: "image/png" }));
        await saveDemoPhotos([{ id: crypto.randomUUID(), ...result, name: `Twibbon ${templates.find(item => item.id === template)?.name}`, source: "twibbon", createdAt: new Date().toISOString() }]);
        setConsent(false); refresh(); setStatus("Twibbon tersimpan di album demo browser ini. Satu slot foto digunakan, bukan dikirim ke Google Drive.");
      } else { downloadBlob(blob, `alya-raka-${template}-demo.png`); setStatus("PNG 1080 × 1350 siap diunduh. Jika terbuka sebagai gambar di ponsel, tahan gambar lalu pilih Simpan."); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Gambar belum berhasil dibuat. Coba lagi."); refresh(); }
    finally { setBusy(""); exportLock.current = false; }
  }
  return <div className="studio-layout"><div className="studio-preview-column"><div className="preview-label"><span>PRATINJAU BINGKAI</span><span>4:5 · 1080 × 1350</span></div><div className={`canvas-wrap frame-${template} ${image ? "has-photo" : ""}`}><canvas ref={canvas} width="1080" height="1350" role="img" aria-label={`Pratinjau twibbon ${templates.find(item => item.id === template)?.name}${image ? ", dengan foto pilihan Anda" : ", belum ada foto"}`} onPointerDown={e => { if (!image || busy) return; drag.current = { x: e.clientX, y: e.clientY, originalX: x, originalY: y }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { if (!drag.current) return; const bounds = e.currentTarget.getBoundingClientRect(); const nextX = Math.max(0, Math.min(100, drag.current.originalX - (e.clientX - drag.current.x) / bounds.width * 100)); const nextY = Math.max(0, Math.min(100, drag.current.originalY - (e.clientY - drag.current.y) / bounds.height * 100)); if (nextX !== x || nextY !== y) { setX(nextX); setY(nextY); setReady(false); } }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}/>{!image && <div className="canvas-empty" aria-hidden="true"><Icon name="image" size={34}/><span>Foto Anda,<br/><em>di dalam cerita ini.</em></span></div>}</div><p className="small-note preview-hint">{image ? "Geser foto pada pratinjau, atau gunakan kontrol posisi." : "Buka kamera atau pilih foto untuk melihat hasil bingkai. Foto diproses di perangkat, tanpa upload otomatis."}</p></div>
    <div className="studio-controls"><fieldset className="frame-picker"><legend><span className="step-no">01</span> Pilih bingkai Anda</legend><div className="frame-options">{templates.map(item => <label className={`frame-option ${template === item.id ? "is-selected" : ""}`} key={item.id}><input type="radio" name="frame" value={item.id} checked={template === item.id} disabled={!!busy} onChange={() => { setTemplate(item.id); setReady(false); setStatus(""); }}/><span className={`frame-thumb thumb-${item.id}`} style={{ backgroundColor: item.color }}><img src="/florals/bouquet.svg" alt="" width="80" height="106"/><i>A & R</i></span><span>{item.name}</span>{template === item.id && <span className="selected-check"><Icon name="check" size={12}/></span>}</label>)}</div><p className="small-note">{templates.find(item => item.id === template)?.description}</p></fieldset>
    <div className="studio-step"><h2><span className="step-no">02</span> Tambahkan foto</h2><input ref={input} type="file" id="twibbon-photo" accept="image/jpeg,image/png,image/webp" className="visually-hidden" tabIndex={-1} onChange={e => { void select(e.target.files?.[0]); e.target.value = ""; }} disabled={!!busy}/><label htmlFor="twibbon-photo" className="visually-hidden">Pilih foto untuk twibbon</label><CameraCapture disabled={!!busy} onCapture={select} onGallery={() => input.current?.click()}/><button className="button button-outline full-width" disabled={!!busy} onClick={() => input.current?.click()}><Icon name="plus" size={18}/>{image ? "Ganti foto" : "Pilih foto Anda"}</button><button className="text-button example-button" onClick={useExample} disabled={!!busy}>Atau coba dengan foto contoh</button><span className="small-note">JPG, PNG, WebP · Maks. 10 MiB · Maks. 40 MP</span></div>
    <fieldset className="crop-controls" disabled={!image || !!busy}><legend><span className="step-no">03</span> Sesuaikan posisi</legend><div className="range-label"><label htmlFor="zoom">Perbesar foto</label><output htmlFor="zoom">{zoom.toFixed(1)}×</output></div><input id="zoom" type="range" min="1" max="3" step="0.05" value={zoom} onChange={e => { setZoom(Number(e.target.value)); setReady(false); }}/><div className="position-controls"><div><label htmlFor="position-x">Horizontal</label><input id="position-x" type="range" min="0" max="100" value={x} onChange={e => { setX(Number(e.target.value)); setReady(false); }}/></div><div><label htmlFor="position-y">Vertikal</label><input id="position-y" type="range" min="0" max="100" value={y} onChange={e => { setY(Number(e.target.value)); setReady(false); }}/></div></div><button className="text-button" onClick={reset}><Icon name="reset" size={16}/> Reset posisi</button></fieldset>
    {renderError && <p className="error-box" role="alert">{renderError} <button className="text-button" onClick={() => { setTemplate(template === "ivory" ? "rose" : "ivory"); }}>Muat bingkai lain</button></p>}{error && <p className="error-box" role="alert">{error}</p>}{status && <p className="success-box" role="status">{status}</p>}{busy && <p className="status-box" role="status">{busy}</p>}
    <button className="button full-width" disabled={!image || !ready || !!busy} onClick={() => exportPhoto(false)}><Icon name="download" size={18}/> Unduh foto PNG</button><p className="small-note centered">Download tidak memakai kuota foto.</p>
    <div className="studio-save"><div className="save-heading"><h3>Simpan juga di album?</h3><span>{loading ? "Memuat kuota…" : `${remaining} / 7 slot tersisa`}</span></div><p>Mode demo: hasil hanya tersimpan di browser ini, bukan di Google Drive.</p><label className="consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={!!busy}/><span>Saya memiliki izin membagikan foto ini dan setuju menyimpan hasilnya di album demo.</span></label>{storeError && <p className="error-box" role="alert">{storeError} <button className="text-button" onClick={refresh}>Coba lagi</button></p>}<button className="button button-outline full-width" disabled={!image || !ready || !consent || !!busy || loading || remaining < 1 || !!storeError} onClick={() => exportPhoto(true)}><Icon name="camera" size={18}/>{remaining === 0 ? "Kuota demo sudah penuh" : "Simpan ke album demo"}</button><Link className="text-link centered-link" href={`${event.base}/album`}>Lihat album demo <Icon name="arrow" size={16}/></Link></div>
    </div></div>;
}

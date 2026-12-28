"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { event, qrTarget } from "@/lib/event";
import { downloadBlob } from "@/lib/images";
import { kitFormats, kitPrintStyle, normalizeQrOrigin, qrOriginKind, type KitFormat, type QrSelection } from "@/lib/event-kit";
import { Floral } from "./site-shell";
import { Icon } from "./icon";

type Code = { action: "moments" | "twibbon"; url: string; png: string };
type Generation = { origin: string; codes: Code[]; error: string };

export function EventKit({ initialOrigin }: { initialOrigin: string }) {
  const [format, setFormat] = useState<KitFormat>("poster");
  const [selection, setSelection] = useState<QrSelection>("both");
  const [origin, setOrigin] = useState(initialOrigin);
  const [draft, setDraft] = useState(initialOrigin);
  const [originError, setOriginError] = useState("");
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [revision, setRevision] = useState(0);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const fullscreenButton = useRef<HTMLButtonElement>(null);
  const exitButton = useRef<HTMLButtonElement>(null);
  const wasFullscreen = useRef(false);
  const actionLock = useRef(false);

  const ready = generation?.origin === origin && generation.codes.length === 2 && !generation.error;
  const failed = generation?.origin === origin ? generation.error : "";
  const codes = ready ? generation.codes.filter(code => selection === "both" || code.action === selection) : [];
  const currentFormat = kitFormats.find(item => item.id === format)!;
  const originKind = qrOriginKind(origin);

  useEffect(() => {
    let active = true;
    Promise.all((["moments", "twibbon"] as const).map(async action => ({
      action,
      url: qrTarget(action, origin),
      png: await QRCode.toDataURL(qrTarget(action, origin), { width: 1200, margin: 4, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }),
    }))).then(result => { if (active) setGeneration({ origin, codes: result, error: "" }); })
      .catch(() => { if (active) setGeneration({ origin, codes: [], error: "QR belum bisa dibuat. Coba muat ulang pratinjau." }); });
    return () => { active = false; };
  }, [origin, revision]);

  useEffect(() => {
    function changed() {
      const active = document.fullscreenElement === stage.current;
      setFullscreen(active);
      if (active) exitButton.current?.focus();
      else if (wasFullscreen.current) fullscreenButton.current?.focus();
      wasFullscreen.current = active;
    }
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);

  function applyOrigin(e: React.FormEvent) {
    e.preventDefault();
    try {
      const next = normalizeQrOrigin(draft);
      setOrigin(next); setDraft(next); setOriginError(""); setActionError("");
    } catch (error) { setOriginError(error instanceof Error ? error.message : "Alamat belum valid."); }
  }

  function useBrowserOrigin() {
    setOrigin(window.location.origin); setDraft(window.location.origin); setOriginError(""); setActionError("");
  }

  async function print() {
    if (!ready || actionLock.current || !stage.current) return;
    actionLock.current = true; setBusy("Menyiapkan cetakan…"); setActionError("");
    try {
      await document.fonts.ready;
      await Promise.all(Array.from(stage.current.querySelectorAll("img")).map(image => image.decode()));
      window.print();
    } catch { setActionError("Cetakan belum dapat dibuka. Pastikan semua gambar termuat, lalu coba lagi."); }
    finally { setBusy(""); actionLock.current = false; }
  }

  async function toggleFullscreen() {
    setActionError("");
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (stage.current?.requestFullscreen) await stage.current.requestFullscreen();
      else throw new Error("unsupported");
    } catch { setActionError("Browser ini belum mengizinkan layar penuh. Gunakan pratinjau atau buka halaman TV terpisah."); }
  }

  async function downloadSvg(code: Code) {
    if (actionLock.current) return;
    actionLock.current = true; setBusy("Membuat SVG…"); setActionError("");
    try {
      const svg = await QRCode.toString(code.url, { type: "svg", margin: 4, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
      downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `alya-raka-${code.action}.svg`);
    } catch { setActionError("SVG belum berhasil dibuat. Coba lagi atau unduh PNG."); }
    finally { setBusy(""); actionLock.current = false; }
  }

  return <>
    <style>{kitPrintStyle(format)}</style>
    <div className="kit-layout container">
      <aside className="kit-controls no-print" aria-label="Pengaturan perlengkapan acara">
        <fieldset className="kit-format-picker"><legend>Format perlengkapan</legend><div className="kit-format-options">{kitFormats.map(item => <label key={item.id} className={`kit-format-option ${format === item.id ? "selected" : ""}`}><input type="radio" name="kit-format" value={item.id} checked={format === item.id} onChange={() => { setFormat(item.id); setActionError(""); }}/><span className={`paper-symbol symbol-${item.id}`} aria-hidden="true"/><span><strong>{item.label}</strong><small>{item.detail}</small></span><Icon name={format === item.id ? "check" : "chevron"} size={16}/></label>)}</div><a className="text-link kit-preview-jump" href="#kit-preview-title">Lihat pratinjau <Icon name="arrow" size={16}/></a></fieldset>
        <fieldset className="kit-qr-picker"><legend>QR yang ditampilkan</legend><div className="kit-qr-options">{([{ value: "both", label: "Dua QR" }, { value: "moments", label: "Momen saja" }, { value: "twibbon", label: "Twibbon saja" }] as const).map(item => <label key={item.value}><input type="radio" name="kit-qr" checked={selection === item.value} value={item.value} onChange={() => setSelection(item.value)}/><span>{item.label}</span></label>)}</div><p className="small-note">Kedua QR menuju fitur berbeda pada acara yang sama. Foto biasa dan twibbon memakai kuota browser yang sama.</p></fieldset>
        <form className="kit-origin-form" onSubmit={applyOrigin} noValidate><label htmlFor="kit-origin">Alamat website untuk QR</label><p id="kit-origin-help">Untuk tes dari HP, gunakan IP komputer di Wi-Fi yang sama, bukan localhost.</p><input id="kit-origin" type="url" autoComplete="off" spellCheck={false} inputMode="url" value={draft} onChange={e => setDraft(e.target.value)} aria-describedby={originError ? "kit-origin-help kit-origin-error" : "kit-origin-help"} aria-invalid={!!originError}/>{originError && <p id="kit-origin-error" className="error-box" role="alert">{originError}</p>}<div className="button-row"><button className="button button-small button-outline" type="submit">Terapkan alamat</button><button className="text-button" type="button" onClick={useBrowserOrigin}>Gunakan alamat browser</button></div><p className="small-note">Perubahan hanya untuk pratinjau dan unduhan di halaman ini, bukan mengubah domain atau melakukan deployment.</p></form>
        <div className="kit-primary-actions">{format !== "screen" ? <button className="button full-width" disabled={!ready || !!busy} onClick={print}><Icon name="print" size={18}/>{busy || (format === "poster" ? "Cetak poster A4" : "Cetak kartu meja A6")}</button> : <button ref={fullscreenButton} className="button full-width" disabled={!ready || !!busy} onClick={toggleFullscreen}><Icon name="expand" size={18}/>{fullscreen ? "Keluar layar penuh" : "Tampilkan layar penuh"}</button>}<p className="small-note">{format === "screen" ? "Tampilkan QR statis di TV. Tidak ada musik atau slideshow otomatis." : "Di dialog cetak, pilih printer atau Simpan sebagai PDF. Gunakan skala 100%, aktifkan grafis latar, dan matikan header/footer browser."}</p>{actionError && <p className="error-box" role="alert">{actionError}</p>}</div>
      </aside>
      <section className="kit-preview-column" aria-labelledby="kit-preview-title"><div className="kit-preview-toolbar no-print"><div><span className="eyebrow">PRATINJAU LANGSUNG</span><h2 id="kit-preview-title">{currentFormat.label}</h2></div><span className="small-note">{format === "screen" ? "16:9" : format === "poster" ? "210 × 297 mm" : "148 × 105 mm"}</span></div>
        <aside className={`kit-origin-notice no-print ${originKind}`}><Icon name={originKind === "https" ? "check" : "pin"} size={18}/><p>{originKind === "loopback" ? <>QR masih menuju <strong>localhost/perangkat ini</strong>. Tidak bisa dipindai dari HP lain. Ganti dengan IP LAN untuk tes, atau domain HTTPS untuk acara.</> : originKind === "http" ? <>Alamat <strong>HTTP untuk pengujian</strong>. Pastikan bisa dibuka dari HP di jaringan yang sama. Untuk produksi, gunakan HTTPS.</> : <>Alamat <strong>HTTPS sudah dipilih</strong>, tetapi koneksinya belum diverifikasi. Coba kedua tautan dan scan hasil cetak sebelum dibagikan.</>}</p></aside>
        <div className={`kit-preview-stage stage-${format}`} ref={stage}><button className="kit-fullscreen-exit button button-small no-print" ref={exitButton} onClick={toggleFullscreen}><Icon name="close" size={17}/> Keluar layar penuh</button>
          {!ready ? <div className="kit-generation-state no-print" role={failed ? "alert" : "status"}><Icon name="image" size={30}/><h3>{failed ? "Pratinjau belum tersedia." : "Menyiapkan dua QR…"}</h3><p>{failed || "Gambar QR dibuat di browser, tanpa layanan QR pihak ketiga."}</p>{failed && <button className="button button-outline" onClick={() => setRevision(value => value + 1)}>Coba lagi</button>}</div> : <article className={`kit-printable sheet-${format} ${selection !== "both" ? "single-code" : ""}`} data-format={format} aria-label={`Pratinjau ${currentFormat.label} untuk Alya dan Raka`}>
            <div className="kit-sheet-decoration" aria-hidden="true"><Floral className="sheet-floral-top"/><Floral className="sheet-floral-bottom"/></div><div className="kit-sheet-content"><div className="kit-sheet-top"><span className="kit-sheet-kicker">DARI SUDUT PANDANG ANDA</span><p className="kit-sheet-names">Alya <em>&</em> Raka</p><span className="kit-sheet-date">20 JUNI 2027 · DEMO UNDANGAN</span></div><h2 className="kit-sheet-heading">{selection === "twibbon" ? <>Satu bingkai.<br/><em>Sebuah kenangan.</em></> : <>Bantu kami menyimpan<br/><em>cerita hari ini.</em></>}</h2><p className="kit-sheet-intro">{selection === "twibbon" ? "Pilih bingkai, tambahkan foto, dan bawa pulang kenangannya." : "Ada momen yang hanya Anda yang melihatnya. Bagikan cerita dari kamera Anda."}</p><div className="kit-sheet-codes">{codes.map(code => <section className="kit-sheet-code" key={code.action}><div className="kit-code-label"><Icon name={code.action === "moments" ? "camera" : "flower"} size={20}/><h3>{code.action === "moments" ? "Bagikan momen" : "Buat twibbon"}</h3></div><img src={code.png} width="1200" height="1200" alt={`QR ${code.action === "moments" ? "berbagi momen" : "twibbon"} menuju ${code.url}`}/><p>{code.action === "moments" ? "Pilih hingga 7 foto dari browser Anda. Tanpa login." : "Pilih bingkai floral, tambahkan foto, lalu unduh."}</p><span className="kit-sheet-url">{code.url}</span></section>)}</div><p className="kit-sheet-thanks">Terima kasih sudah menjadi bagian cerita kami.</p><p className="kit-sheet-demo">DEMO · Foto hanya tersimpan di browser. Google Drive belum terhubung.{originKind === "loopback" && " QR localhost hanya untuk perangkat ini."}</p></div>
          </article>}
        </div>
        <div className="kit-downloads no-print"><div><h3>Butuh QR-nya saja?</h3><p>Unduh gambar sesuai alamat yang sedang diterapkan.</p></div>{codes.map(code => <div className="kit-download-row" key={code.action}><span>{code.action === "moments" ? "Bagikan momen" : "Buat twibbon"}</span><div><a className="text-link" href={code.png} download={`alya-raka-${code.action}.png`}><Icon name="download" size={15}/> PNG</a><button className="text-button" onClick={() => downloadSvg(code)} disabled={!!busy}>SVG</button><a className="text-link" href={code.url} target="_blank" rel="noopener noreferrer">Coba tautan <Icon name="arrow" size={15}/></a></div></div>)}</div>
      </section>
    </div>
    <section className="kit-workflow container no-print" aria-labelledby="kit-workflow-title"><div><span className="eyebrow">DARI PERSIAPAN SAMPAI KENANGAN</span><h2 id="kit-workflow-title">Undangannya tetap.<br/><em>Kenangannya bertambah.</em></h2><p>Tamu yang sudah membuka undangan cukup menekan tombol fitur. QR cetak ditujukan untuk tamu di lokasi acara.</p><Link href={event.base} className="text-link">Lihat undangan <Icon name="arrow" size={16}/></Link></div><dl><div><dt>Sebelum acara</dt><dd>Siapkan poster di pintu masuk dan kartu di meja tamu. Coba kedua QR dari HP terlebih dahulu.</dd></div><div><dt>Saat hari bahagia</dt><dd>Tamu scan, memilih foto, atau membuat twibbon tanpa login. Letakkan QR di tempat yang terang dan mudah dijangkau.</dd></div><div><dt>Sesudah acara</dt><dd>Pada versi produksi, penyelenggara dapat menutup upload dan membagikan album sesuai pengaturan privasi.</dd></div></dl></section>
  </>;
}

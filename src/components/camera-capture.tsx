"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cameraConstraints, cameraErrorMessage, captureCameraFrame, stopCameraStream } from "@/lib/camera";
import { Icon } from "./icon";

type Phase = "idle" | "opening" | "live" | "capturing" | "review" | "using" | "error";

type Props = {
  disabled: boolean;
  onCapture: (file: File) => Promise<boolean>;
  onGallery: () => void;
};

export function CameraCapture({ disabled, onCapture, onGallery }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const request = useRef(0);
  const activeDevice = useRef<string | undefined>(undefined);
  const photo = useRef<File | null>(null);
  const photoUrl = useRef<string | null>(null);
  const captureButton = useRef<HTMLButtonElement>(null);
  const useButton = useRef<HTMLButtonElement>(null);
  const captureLock = useRef(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [reviewUrl, setReviewUrl] = useState("");
  const [mirror, setMirror] = useState(true);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);

  const stopStream = useCallback(() => {
    const previous = stream.current;
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    stopCameraStream(previous);
  }, []);

  const release = useCallback(() => {
    request.current++;
    stopStream();
    if (photoUrl.current) URL.revokeObjectURL(photoUrl.current);
    photoUrl.current = null;
    photo.current = null;
    activeDevice.current = undefined;
  }, [stopStream]);

  const close = useCallback(() => {
    release();
    dialog.current?.close();
    setPhase("idle"); setError(""); setReviewUrl(""); setDevices([]);
  }, [release]);

  useEffect(() => {
    const hidden = () => { if (document.hidden) close(); };
    const pageHidden = () => close();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", pageHidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", pageHidden);
      release();
    };
  }, [close, release]);

  useEffect(() => {
    if (phase === "live") captureButton.current?.focus();
    if (phase === "review") useButton.current?.focus();
  }, [phase]);

  async function start(deviceId?: string) {
    release();
    const ticket = request.current;
    setPhase("opening"); setError(""); setReviewUrl("");
    if (!window.isSecureContext) {
      setError("Kamera browser memerlukan HTTPS atau localhost. Alamat IP LAN dengan HTTP tidak mendukung kamera langsung; gunakan galeri atau akses situs melalui HTTPS.");
      setPhase("error"); return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Browser ini belum menyediakan akses kamera. Gunakan browser lain atau pilih foto dari galeri.");
      setPhase("error"); return;
    }
    try {
      const acquired = await navigator.mediaDevices.getUserMedia(cameraConstraints(deviceId));
      if (ticket !== request.current || !dialog.current?.open) { stopCameraStream(acquired); return; }
      stream.current = acquired;
      const track = acquired.getVideoTracks()[0];
      if (!track || !video.current) throw new Error("Camera unavailable");
      activeDevice.current = track.getSettings().deviceId || deviceId;
      track.addEventListener("ended", () => {
        if (stream.current !== acquired || !dialog.current?.open) return;
        stopStream(); setError("Kamera terputus. Hubungkan kembali kamera atau pilih foto dari galeri."); setPhase("error");
      });
      video.current.srcObject = acquired;
      await video.current.play();
      if (ticket !== request.current || stream.current !== acquired || !dialog.current?.open) return;
      setPhase("live");
      const available = navigator.mediaDevices.enumerateDevices ? await navigator.mediaDevices.enumerateDevices().catch(() => []) : [];
      if (ticket === request.current && dialog.current?.open) setDevices(available.filter(item => item.kind === "videoinput" && item.deviceId));
    } catch (reason) {
      if (ticket !== request.current || !dialog.current?.open) return;
      stopStream(); setError(cameraErrorMessage(reason)); setPhase("error");
    }
  }

  function open() {
    dialog.current?.showModal();
    void start();
  }

  function changeCamera() {
    const current = devices.findIndex(item => item.deviceId === activeDevice.current);
    const next = devices[(current + 1) % devices.length];
    if (next && next.deviceId !== activeDevice.current) void start(next.deviceId);
  }

  async function capture() {
    if (!video.current || phase !== "live" || captureLock.current) return;
    captureLock.current = true;
    const ticket = request.current;
    setPhase("capturing"); setError("");
    try {
      const file = await captureCameraFrame(video.current, mirror);
      if (ticket !== request.current || !dialog.current?.open) return;
      stopStream();
      photo.current = file;
      photoUrl.current = URL.createObjectURL(file);
      setReviewUrl(photoUrl.current); setPhase("review");
    } catch (reason) {
      if (ticket === request.current && dialog.current?.open) {
        setError(reason instanceof Error ? reason.message : "Foto belum berhasil diambil. Silakan coba lagi.");
        setPhase("live");
      }
    } finally { captureLock.current = false; }
  }

  async function usePhoto() {
    if (!photo.current || phase !== "review" || captureLock.current) return;
    captureLock.current = true;
    const ticket = request.current;
    setPhase("using"); setError("");
    try {
      const accepted = await onCapture(photo.current);
      if (ticket !== request.current || !dialog.current?.open) return;
      if (accepted) close();
      else { setPhase("review"); setError("Foto belum dapat dipakai. Coba ambil ulang atau pilih dari galeri."); }
    } catch {
      if (ticket === request.current && dialog.current?.open) { setPhase("review"); setError("Foto belum dapat dipakai. Silakan coba lagi."); }
    } finally { captureLock.current = false; }
  }

  const reviewing = phase === "review" || phase === "using";
  return <>
    <button ref={launcher} type="button" className="button full-width camera-launch" disabled={disabled} onClick={open}><Icon name="camera" size={19}/> Buka kamera</button>
    <p className="camera-launch-note small-note">Ambil foto langsung. Browser akan meminta izin kamera, tanpa mikrofon.</p>
    <dialog ref={dialog} className="camera-dialog" aria-labelledby="camera-title" aria-describedby="camera-description" onCancel={release} onClose={() => { if (!dialog.current?.open) { close(); if (!document.hidden) launcher.current?.focus({ preventScroll: true }); } }} onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="camera-heading"><div><span className="eyebrow">STUDIO TWIBBON</span><h2 id="camera-title">{reviewing ? "Suka dengan fotonya?" : "Senyum untuk hari ini."}</h2></div><button type="button" className="icon-button" aria-label="Tutup kamera" onClick={close}><Icon name="close"/></button></div>
      <p id="camera-description" className="camera-description">{reviewing ? "Kamera sudah berhenti. Gunakan foto untuk menambahkan bingkai, atau ambil ulang." : "Foto dipotong 4:5 sesuai pratinjau. Bingkai ditambahkan setelah Anda memilih Gunakan foto."}</p>
      <div className="camera-stage">
        <video ref={video} width="1080" height="1350" autoPlay playsInline muted aria-label="Pratinjau kamera langsung" className={mirror ? "mirrored" : ""} hidden={reviewing || phase === "error" || phase === "idle"}/>
        {reviewing && reviewUrl && <img src={reviewUrl} width="1080" height="1350" alt="Pratinjau foto yang baru diambil, belum disimpan ke album"/>}
        {(phase === "opening" || phase === "error" || phase === "idle") && <div className="camera-placeholder"><Icon name="camera" size={36}/><p>{phase === "opening" ? "Menunggu izin dan menyiapkan kamera…" : "Pratinjau kamera belum tersedia."}</p><small>Kamera tidak menyimpan atau mengirim foto otomatis.</small></div>}
        {phase === "live" && <span className="camera-guide" aria-hidden="true"/>}
      </div>
      {error && <p className="error-box" role="alert">{error}</p>}
      {phase === "opening" && <p className="camera-status" role="status">Izinkan kamera pada permintaan browser. Anda bisa menutup dialog jika tidak ingin melanjutkan.</p>}
      {(phase === "capturing" || phase === "using") && <p className="camera-status" role="status">{phase === "capturing" ? "Mengambil foto di perangkat…" : "Menyiapkan foto untuk bingkai…"}</p>}
      {phase === "live" && <div className="camera-options"><label><input type="checkbox" checked={mirror} onChange={e => setMirror(e.target.checked)}/> Mode cermin</label><button type="button" className="text-button" disabled={devices.length < 2} onClick={changeCamera}><Icon name="reset" size={16}/> Ganti kamera</button></div>}
      <div className="camera-actions">
        {phase === "live" && <button type="button" ref={captureButton} className="button" onClick={capture}><Icon name="camera" size={19}/> Ambil foto</button>}
        {reviewing && <><button type="button" ref={useButton} className="button" disabled={phase === "using"} onClick={usePhoto}><Icon name="check" size={18}/> Gunakan foto</button><button type="button" className="button button-outline" disabled={phase === "using"} onClick={() => start(activeDevice.current)}><Icon name="reset" size={17}/> Ambil ulang</button></>}
        {phase === "error" && <button type="button" className="button button-outline" onClick={() => start()}>Coba kamera lagi</button>}
        <button type="button" className="text-button" disabled={phase === "using" || phase === "capturing"} onClick={() => { close(); onGallery(); }}>Pilih dari galeri</button>
      </div>
      <p className="camera-privacy small-note">Tidak merekam video atau audio. Foto baru masuk album jika Anda menyimpannya secara terpisah. Kamera berhenti saat ditutup, foto diambil, atau halaman ditinggalkan.</p>
    </dialog>
  </>;
}

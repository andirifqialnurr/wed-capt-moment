"use client";

import { useRef, useState } from "react";
import { Icon } from "./icon";

export function MusicControl() {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  async function toggle() {
    const player = audio.current;
    if (!player) return;
    setError("");
    if (!player.paused) { player.pause(); return; }
    try { player.volume = .35; await player.play(); }
    catch { setError("Musik belum bisa diputar. Tekan lagi untuk mencoba."); }
  }
  return <div className="music-widget"><audio ref={audio} src="/audio/garden-light.m4a" preload="none" loop onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => { setPlaying(false); setError("Musik tidak tersedia. Undangan tetap bisa dibuka."); }}/><button className={`music-button ${playing ? "playing" : ""}`} onClick={toggle} aria-pressed={playing}><Icon name={playing ? "pause" : "music"} size={18}/><span>{playing ? "Matikan musik" : "Putar musik"}</span></button>{error && <p role="status" className="music-error">{error}</p>}</div>;
}

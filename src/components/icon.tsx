import type { CSSProperties } from "react";

type Name = "camera" | "flower" | "arrow" | "music" | "pause" | "close" | "download" | "plus" | "check" | "calendar" | "pin" | "image" | "menu" | "chevron" | "reset" | "print" | "expand";
const paths: Record<Name, React.ReactNode> = {
  camera: <><path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="4"/></>,
  flower: <><path d="M12 9C3-2 0 12 9 12c-11 9 3 12 3 3 9 11 12-3 3-3C26 3 12 0 12 9Z"/><circle cx="12" cy="12" r="2"/></>,
  arrow: <><path d="M4 12h15m-6-6 6 6-6 6"/></>,
  music: <><path d="M9 18V5l11-2v13M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/></>,
  pause: <><path d="M8 5v14M16 5v14" strokeWidth="3"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  calendar: <><rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4m8-4v4m-9 7h3m4 0h3m-10 3h3"/></>,
  pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  chevron: <path d="m8 4 8 8-8 8"/>,
  reset: <><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/></>,
  print: <><path d="M7 8V3h10v5M7 17H4V8h16v9h-3"/><path d="M7 13h10v8H7zM17 11h.01"/></>,
  expand: <><path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/></>,
};

export function Icon({ name, size = 20, style }: { name: Name; size?: number; style?: CSSProperties }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}>{paths[name]}</svg>;
}

"use client";
import { Icon } from "./icon";

export function PrintButton() {
  return <button className="button button-outline print-button" onClick={() => window.print()}><Icon name="download" size={18}/> Cetak dua QR</button>;
}

export const event = {
  slug: "alya-raka",
  publicId: "ivory-garden",
  bride: "Alya",
  groom: "Raka",
  date: "2027-06-20T10:00:00+07:00",
  dateLabel: "Minggu, 20 Juni 2027",
  venue: "Kebun Raya Bogor",
  location: "Bogor, Jawa Barat",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Kebun+Raya+Bogor",
  base: "/e/alya-raka",
  maxPhotos: 7,
} as const;

export const photos = [
  { src: "/demo/couple.jpg", alt: "Foto demo pasangan berjalan di tepi pantai saat matahari terbenam", label: "Di antara senja" },
  { src: "/demo/celebration.jpg", alt: "Foto demo suasana pernikahan", label: "Hari yang dirayakan" },
  { src: "/demo/flowers.jpg", alt: "Foto demo rangkaian bunga ranunculus merah muda", label: "Hal-hal kecil" },
  { src: "/demo/together.jpg", alt: "Foto demo dua tangan saling menggenggam dalam pernikahan", label: "Selalu bersama" },
];

export function getSiteOrigin() {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("NEXT_PUBLIC_SITE_URL harus berupa origin HTTP(S) yang valid.");
  }
  return url.origin;
}

export function qrTarget(action: "moments" | "twibbon", origin = getSiteOrigin()) {
  return new URL(`/q/${event.publicId}/${action}`, origin).toString();
}

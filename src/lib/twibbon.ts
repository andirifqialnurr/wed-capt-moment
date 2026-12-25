import { cropRect } from "./images";

export const templates = [
  { id: "ivory", name: "Ivory Garden", description: "Bunga lembut, kenangan hangat.", color: "#eee4d5" },
  { id: "rose", name: "Rose Arch", description: "Lengkung klasik dengan sentuhan rose.", color: "#ead2cb" },
  { id: "botanical", name: "Botanical Classic", description: "Dedaunan hijau, sederhana dan abadi.", color: "#dce3d7" },
] as const;
export type TemplateId = typeof templates[number]["id"];

export function drawTwibbon(ctx: CanvasRenderingContext2D, image: HTMLImageElement | null, bouquet: HTMLImageElement, template: TemplateId, zoom: number, x: number, y: number) {
  const w = 1080, h = 1350;
  const colors = { ivory: "#fbf7ef", rose: "#f2e4df", botanical: "#eaf0e5" };
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = colors[template];
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  if (template === "rose") ctx.roundRect(52, 52, 976, 1120, [488, 488, 12, 12]);
  else ctx.rect(48, 48, w - 96, h - 210);
  ctx.clip();
  ctx.fillStyle = "#dedbd0";
  ctx.fillRect(0, 0, w, h);
  if (image) {
    const crop = cropRect(image.naturalWidth, image.naturalHeight, zoom, x, y);
    ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height);
  }
  ctx.restore();
  ctx.strokeStyle = template === "botanical" ? "#52694d" : "#806329";
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, w - 52, h - 52);
  ctx.strokeRect(35, 35, w - 70, h - 70);
  ctx.fillStyle = colors[template];
  ctx.fillRect(40, h - 194, w - 80, 153);
  if (template === "ivory") {
    ctx.save(); ctx.translate(110, 30); ctx.rotate(-.45); ctx.drawImage(bouquet, -200, -240, 580, 775); ctx.restore();
    ctx.save(); ctx.translate(w - 80, h - 190); ctx.rotate(2.5); ctx.drawImage(bouquet, -130, -350, 570, 760); ctx.restore();
  } else if (template === "rose") {
    ctx.save(); ctx.translate(100, h - 340); ctx.rotate(-.2); ctx.drawImage(bouquet, -180, -360, 600, 800); ctx.restore();
    ctx.save(); ctx.translate(w - 110, h - 340); ctx.scale(-1, 1); ctx.rotate(-.2); ctx.drawImage(bouquet, -180, -360, 600, 800); ctx.restore();
  } else {
    ctx.save(); ctx.translate(70, h - 250); ctx.rotate(-.3); ctx.drawImage(bouquet, -180, -440, 480, 640); ctx.restore();
    ctx.save(); ctx.translate(w - 70, 180); ctx.rotate(Math.PI - .3); ctx.drawImage(bouquet, -180, -440, 480, 640); ctx.restore();
  }
  ctx.fillStyle = colors[template];
  ctx.fillRect(210, h - 185, 660, 135);
  const serif = getComputedStyle(document.body).getPropertyValue("--font-serif").trim();
  const sans = getComputedStyle(document.body).getPropertyValue("--font-sans").trim();
  ctx.textAlign = "center";
  ctx.fillStyle = "#243d34";
  ctx.font = `500 73px ${serif}, Georgia, serif`;
  ctx.fillText("Alya & Raka", w / 2, h - 115);
  ctx.fillStyle = "#5f6259";
  ctx.font = `400 21px ${sans}, sans-serif`;
  ctx.fillText("20 JUNI 2027  ·  DEMO UNDANGAN", w / 2, h - 69);
}

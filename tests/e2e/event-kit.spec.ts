import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import jsQR from "jsqr";

const path = "/e/alya-raka/kit";

async function decodePng(buffer: Buffer) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
}

test("kit format and QR selection update the actual preview", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(path);
  await expect(page.locator(".kit-sheet-code img")).toHaveCount(2);
  for (const [name, id] of [["Poster A4", "poster"], ["Kartu meja A6", "table"], ["Layar TV", "screen"]]) {
    await page.getByRole("radio", { name: new RegExp(name) }).check();
    await expect(page.locator(".kit-printable")).toHaveAttribute("data-format", id);
    await page.getByRole("radio", { name: "Momen saja", exact: true }).check();
    await expect(page.locator(".kit-sheet-code img")).toHaveCount(1);
    await expect(page.locator(".kit-code-label")).toContainText("Bagikan momen");
    await page.getByRole("radio", { name: "Twibbon saja", exact: true }).check();
    await expect(page.locator(".kit-code-label")).toContainText("Buat twibbon");
    await page.getByRole("radio", { name: "Dua QR", exact: true }).check();
    await expect(page.locator(".kit-sheet-code img")).toHaveCount(2);
  }
  expect(errors).toEqual([]);
});

test("QR address validation, LAN origin, PNG/SVG downloads and links agree", async ({ page }) => {
  await page.goto(path);
  await expect(page.getByRole("button", { name: "Cetak poster A4", exact: true })).toBeEnabled();
  await page.getByLabel("Alamat website untuk QR").fill("https://wedding.example/path");
  await page.getByRole("button", { name: "Terapkan alamat", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("tanpa path");
  await page.getByLabel("Alamat website untuk QR").fill("http://192.168.1.10:3000/");
  await page.getByRole("button", { name: "Terapkan alamat", exact: true }).click();
  await expect(page.getByRole("button", { name: "Cetak poster A4", exact: true })).toBeEnabled();
  await expect(page.locator(".kit-origin-notice")).toContainText("HTTP untuk pengujian");
  const expected = "http://192.168.1.10:3000/q/ivory-garden/moments";
  await expect(page.locator(".kit-sheet-url").first()).toHaveText(expected);
  const pngWaiting = page.waitForEvent("download");
  await page.locator(".kit-download-row").first().getByRole("link", { name: "PNG", exact: true }).click();
  const png = await pngWaiting;
  expect(await decodePng(await readFile((await png.path())!))).toBe(expected);
  const svgWaiting = page.waitForEvent("download");
  await page.locator(".kit-download-row").first().getByRole("button", { name: "SVG", exact: true }).click();
  const svg = await svgWaiting;
  expect(await readFile((await svg.path())!, "utf8")).toContain("<svg");
  await expect(page.locator(".kit-download-row").first().getByRole("link", { name: "Coba tautan" })).toHaveAttribute("href", expected);
  await page.getByRole("button", { name: "Gunakan alamat browser", exact: true }).click();
  await expect(page.getByLabel("Alamat website untuk QR")).toHaveValue(new URL(page.url()).origin);
  await expect(page.locator(".kit-origin-notice")).toContainText("localhost/perangkat ini");
  await page.locator(".kit-download-row").first().getByRole("link", { name: "Coba tautan" }).waitFor();
  const popupWaiting = page.waitForEvent("popup");
  await page.locator(".kit-download-row").first().getByRole("link", { name: "Coba tautan" }).click();
  const popup = await popupWaiting;
  await expect(popup).toHaveURL(/\/e\/alya-raka\/moments$/);
  await popup.close();
});

test("print action invokes browser printing and PDFs have one correctly sized page", async ({ page }) => {
  await page.goto(path);
  await expect(page.getByRole("button", { name: "Cetak poster A4", exact: true })).toBeEnabled();
  await page.evaluate(() => { window.print = () => { document.body.dataset.printed = "yes"; }; });
  await page.getByRole("button", { name: "Cetak poster A4", exact: true }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
  await page.evaluate(() => document.fonts.ready);
  for (const [name, width, height] of [["Poster A4", 210, 297], ["Kartu meja A6", 148, 105]] as const) {
    await page.getByRole("radio", { name: new RegExp(name) }).check();
    for (const selection of ["Dua QR", "Momen saja", "Twibbon saja"]) {
      await page.getByRole("radio", { name: selection, exact: true }).check();
      const bytes = await page.pdf({ preferCSSPageSize: true, printBackground: true });
      const pdf = await PDFDocument.load(bytes);
      expect(pdf.getPageCount()).toBe(1);
      const paper = pdf.getPage(0).getSize();
      expect(paper.width).toBeCloseTo(width * 72 / 25.4, 0);
      expect(paper.height).toBeCloseTo(height * 72 / 25.4, 0);
    }
  }
  await page.getByRole("button", { name: "Cetak kartu meja A6", exact: true }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
});

test("TV fullscreen can open, close and return keyboard focus", async ({ page }) => {
  await page.goto(path);
  await page.getByRole("radio", { name: /Layar TV/ }).check();
  await expect(page.getByRole("button", { name: "Tampilkan layar penuh", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Tampilkan layar penuh", exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.className.includes("kit-preview-stage"))).toBe(true);
  const exit = page.locator(".kit-fullscreen-exit");
  await expect(exit).toBeVisible();
  await expect(exit).toBeFocused();
  await exit.click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  await expect(page.getByRole("button", { name: "Tampilkan layar penuh", exact: true })).toBeFocused();
});

test("fullscreen rejection has a real error state", async ({ page }) => {
  await page.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.reject(new Error("not allowed")); });
  await page.goto(path);
  await page.getByRole("radio", { name: /Layar TV/ }).check();
  await page.getByRole("button", { name: "Tampilkan layar penuh", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("belum mengizinkan layar penuh");
});

test("kit reflows, supports keyboard selection and passes automated accessibility checks", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 390, 640, 768, 1024, 1440, 1920, 3840]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    await expect(page.getByRole("button", { name: "Cetak poster A4", exact: true })).toBeEnabled();
    for (const format of ["Poster A4", "Kartu meja A6", "Layar TV"]) {
      await page.getByRole("radio", { name: new RegExp(format) }).check();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width} ${format}`).toBe(true);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path);
  await page.getByRole("radio", { name: /Poster A4/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: /Kartu meja A6/ })).toBeChecked();
  await page.getByRole("link", { name: "Lihat pratinjau", exact: true }).click();
  await expect(page).toHaveURL(/#kit-preview-title$/);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const format of ["Poster A4", "Kartu meja A6", "Layar TV"]) {
      await page.getByRole("radio", { name: new RegExp(format) }).check();
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), `${width} ${format}`).toEqual([]);
    }
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.addStyleTag({ content: "html {font-size: 200%}" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

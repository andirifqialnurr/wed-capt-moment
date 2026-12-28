import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import jsQR from "jsqr";
import { readFile } from "node:fs/promises";

const base = "/e/alya-raka";
const photo = "public/demo/flowers.jpg";

test("invitation, audio, calendar, gallery and keyboard dialog", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Buka undangan", exact: true }).click();
  await expect(page).toHaveURL(/#pasangan$/);
  const player = page.getByRole("button", { name: "Putar musik", exact: true });
  await player.click();
  await expect(page.getByRole("button", { name: "Matikan musik", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.locator("audio").evaluate((audio: HTMLAudioElement) => !audio.paused && audio.currentTime > 0)).toBe(true);
  await page.getByRole("button", { name: "Matikan musik", exact: true }).click();
  await expect(page.locator("audio")).toHaveJSProperty("paused", true);
  const ics = await request.get("/api/calendar");
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  expect(await ics.text()).toContain("DTSTART:20270620T030000Z");
  await expect(page.getByRole("link", { name: /Buka lokasi di Google Maps/ })).toHaveAttribute("href", /google.com\/maps/);
  await page.getByRole("button", { name: "Perbesar foto demo: Di antara senja" }).click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.getByRole("button", { name: "Berikutnya", exact: true }).click();
  await expect(page.locator("#lightbox-title")).toContainText("Hari yang dirayakan");
  await page.getByRole("button", { name: "Sebelumnya", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Perbesar foto demo: Di antara senja" })).toBeFocused();
  expect(errors).toEqual([]);
});

test("photo upload is local, persists after reload, and can be reset", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", req => { if (req.method() !== "GET") writes.push(req.url()); });
  await page.goto(`${base}/moments`);
  await expect(page.getByText("0 dari 7 foto sudah digunakan")).toBeVisible();
  await page.locator("#moment-photos").setInputFiles([photo, "public/demo/together.jpg"]);
  await expect(page.locator(".selected-photo")).toHaveCount(2);
  await page.getByRole("button", { name: "Hapus pilihan together.jpg" }).click();
  await expect(page.locator(".selected-photo")).toHaveCount(1);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Simpan 1 foto ke demo" }).click();
  await expect(page.getByRole("status")).toContainText("1 foto tersimpan");
  await page.reload();
  await expect(page.getByText("1 dari 7 foto sudah digunakan")).toBeVisible();
  await page.getByRole("link", { name: /Lihat album demo/ }).click();
  await expect(page.locator(".guest-photo")).toHaveCount(1);
  await page.locator(".guest-photo").click();
  await expect(page.locator("dialog[open] img")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Unduh foto", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("kenangan-demo.jpg");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Reset album & kuota demo" }).click();
  await page.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(page.locator(".guest-photo")).toHaveCount(1);
  await page.getByRole("button", { name: "Reset album & kuota demo" }).click();
  await page.getByRole("button", { name: "Hapus & reset demo" }).click();
  await expect(page.getByRole("heading", { name: /Halaman pertamanya/ })).toBeVisible();
  expect(writes).toEqual([]);
});

test("legacy Blob photos remain readable after the portable storage update", async ({ page }) => {
  await page.goto(`${base}/moments`);
  await expect(page.getByText("0 dari 7 foto sudah digunakan")).toBeVisible();
  const dimensions = await sharp(photo).metadata();
  await page.evaluate(async ({ width, height }) => {
    const blob = await (await fetch("/demo/flowers.jpg")).blob();
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("ivory-garden-demo-v1", 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("photos", "readwrite");
        tx.objectStore("photos").add({ id: "legacy-blob", name: "legacy-flowers.jpg", blob, source: "camera", width, height, createdAt: new Date().toISOString() });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  }, { width: dimensions.width!, height: dimensions.height! });
  await page.goto(`${base}/album`);
  await expect(page.locator(".guest-photo")).toHaveCount(1);
  await expect.poll(() => page.locator(".guest-photo img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(dimensions.width);
  await page.locator(".guest-photo").click();
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Unduh foto", exact: true }).click();
  const downloaded = await waiting;
  expect(await readFile((await downloaded.path())!)).toEqual(await readFile(photo));
});

test("twibbon exports all three real PNGs, reset works, and shares the seven-photo quota", async ({ page }) => {
  await page.goto(`${base}/twibbon`);
  await expect(page.getByRole("button", { name: "Unduh foto PNG" })).toBeDisabled();
  await page.getByRole("button", { name: "Atau coba dengan foto contoh" }).click();
  await expect(page.getByRole("button", { name: "Unduh foto PNG" })).toBeEnabled();
  for (const frame of ["Ivory Garden", "Rose Arch", "Botanical Classic"]) {
    await page.getByRole("radio", { name: frame }).check();
    await page.locator("#zoom").fill("1.5");
    await page.locator("#position-x").fill("35");
    await page.locator("#position-y").fill("65");
    await page.getByRole("button", { name: "Reset posisi" }).click();
    await expect(page.locator("#zoom")).toHaveValue("1");
    await page.getByRole("button", { name: "Reset posisi" }).click();
    await expect(page.getByRole("button", { name: "Unduh foto PNG" })).toBeEnabled();
    const waiting = page.waitForEvent("download");
    await page.getByRole("button", { name: "Unduh foto PNG" }).click();
    const download = await waiting;
    const bytes = await readFile((await download.path())!);
    const metadata = await sharp(bytes).metadata();
    expect([metadata.width, metadata.height, metadata.format]).toEqual([1080, 1350, "png"]);
    expect(bytes.length).toBeGreaterThan(50_000);
  }
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Simpan ke album demo", exact: true }).click();
  await expect(page.locator(".success-box[role='status']")).toContainText("Satu slot foto digunakan");
  await page.goto(`${base}/moments`);
  await expect(page.getByText("1 dari 7 foto sudah digunakan")).toBeVisible();
  await page.locator("#moment-photos").setInputFiles(Array(7).fill(photo));
  await expect(page.locator("main").getByRole("alert")).toContainText("Sisa kuota demo 6 foto");
  await page.locator("#moment-photos").setInputFiles(Array(6).fill(photo));
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Simpan 6 foto ke demo" }).click();
  await expect(page.getByText("7 dari 7 foto sudah digunakan")).toBeVisible();
  await page.goto(`${base}/twibbon`);
  await page.getByRole("button", { name: "Atau coba dengan foto contoh" }).click();
  await expect(page.getByRole("button", { name: "Unduh foto PNG" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Kuota demo sudah penuh" })).toBeDisabled();
});

test("invalid image content and unsupported types are rejected", async ({ page }) => {
  await page.goto(`${base}/moments`);
  await page.locator("#moment-photos").setInputFiles({ name: "photo.heic", mimeType: "image/heic", buffer: Buffer.from("invalid") });
  await expect(page.locator("main").getByRole("alert")).toContainText("HEIC");
  await page.locator("#moment-photos").setInputFiles({ name: "fake.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not an image") });
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Simpan 1 foto ke demo" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Isi file bukan foto");
  await expect(page.getByText("0 dari 7 foto sudah digunakan")).toBeVisible();
});

test("two tabs cannot commit an eighth photo", async ({ page, context }) => {
  await page.goto(`${base}/moments`);
  await page.locator("#moment-photos").setInputFiles(Array(6).fill(photo));
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Simpan 6 foto ke demo" }).click();
  await expect(page.getByText("6 dari 7 foto sudah digunakan")).toBeVisible();
  const second = await context.newPage();
  await second.goto(`${base}/moments`);
  await expect(second.getByText("6 dari 7 foto sudah digunakan")).toBeVisible();
  for (const tab of [page, second]) {
    await tab.locator("#moment-photos").setInputFiles(photo);
    await tab.getByRole("checkbox").check();
  }
  await Promise.all([page.getByRole("button", { name: "Simpan 1 foto ke demo" }).click(), second.getByRole("button", { name: "Simpan 1 foto ke demo" }).click()]);
  await expect.poll(async () => (await page.locator("main").getByRole("alert").count()) + (await second.locator("main").getByRole("alert").count())).toBe(1);
  await page.reload();
  await expect(page.getByText("7 dari 7 foto sudah digunakan")).toBeVisible();
});

test("two QR files decode correctly, redirect distinctly, and unknown routes are safe", async ({ request, page }) => {
  for (const action of ["moments", "twibbon"]) {
    const response = await request.get(`/api/qr/${action}`);
    expect(response.status()).toBe(200);
    const buffer = await response.body();
    const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const code = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    expect(code?.data).toBe(`http://localhost:3000/q/ivory-garden/${action}`);
    const svg = await request.get(`/api/qr/${action}?format=svg`);
    expect(await svg.text()).toContain("<svg");
    await page.goto(`/q/ivory-garden/${action}`);
    await expect(page).toHaveURL(new RegExp(`${base}/${action}$`));
  }
  expect((await request.get("/q/ivory-garden/https://evil.example")).status()).toBe(404);
  expect((await request.get("/api/qr/unknown")).status()).toBe(404);
  expect((await request.get("/e/unknown/moments")).status()).toBe(404);
  await page.goto(`${base}/display`);
  await expect(page.getByText("QR LOKAL", { exact: true })).toBeVisible();
  await expect(page.locator(".qr-card img")).toHaveCount(2);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "PNG", exact: true }).first().click();
  expect((await download).suggestedFilename()).toContain("moments.png");
  await page.evaluate(() => { window.print = () => { document.body.dataset.printed = "yes"; }; });
  await page.getByRole("button", { name: "Cetak dua QR" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
});

test("mobile navigation opens and all destinations exist", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByText("Menu", { exact: true }).click();
  const mobile = page.getByRole("navigation", { name: "Navigasi ponsel" });
  await expect(mobile).toBeVisible();
  await mobile.getByRole("link", { name: "Studio twibbon" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Foto Anda");
  await page.getByText("Menu", { exact: true }).click();
  await page.getByText("Menu", { exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Navigasi ponsel" })).not.toBeVisible();
});

for (const width of [320, 390, 640, 768, 1024, 1440, 1920, 2560, 3840]) {
  test(`responsive reflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const path of ["/", `${base}/moments`, `${base}/twibbon`, `${base}/album`, `${base}/display`]) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path).toBe(true);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
  });
}

test("WCAG automated checks for all screens", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/", `${base}/moments`, `${base}/twibbon`, `${base}/album`, `${base}/display`, "/privasi", "/kredit"]) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), path).toEqual([]);
  }
});

test("keyboard focus, reduced motion, and text enlargement", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Lewati ke konten" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  expect(await page.locator(".hero-art").evaluate(el => getComputedStyle(el).animationName)).toBe("none");
  for (const width of [320, 390, 640]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/", `${base}/moments`, `${base}/twibbon`, `${base}/album`, `${base}/display`]) {
      await page.goto(path);
      await page.addStyleTag({ content: "html { font-size: 200%; }" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${path} at ${width}px / 200% text`).toBe(true);
    }
  }
});

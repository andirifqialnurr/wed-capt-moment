import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import { readFile } from "node:fs/promises";

const base = "/e/alya-raka";
const routes = ["/", base, `${base}/moments`, `${base}/twibbon`, `${base}/album`, `${base}/kit`, `${base}/display`, "/privasi", "/kredit"];
const viewports = [
  [280, 653], [320, 568], [390, 844], [480, 800], [568, 320], [640, 360],
  [768, 1024], [844, 390], [1024, 768], [1280, 720], [1440, 900], [1920, 1080],
  [2560, 1440], [3440, 1440], [3840, 2160], [5120, 1440],
];

async function visit(page: Page, path: string, textScale = 100) {
  await page.goto(path);
  await expect(page.locator("main h1")).toBeVisible();
  if (textScale !== 100) await page.addStyleTag({ content: `html { font-size: ${textScale}%; }` });
  await page.evaluate(() => document.fonts.ready);
}

async function expectReflow(page: Page) {
  const result = await page.evaluate(() => {
    const overflow = [...document.querySelectorAll<HTMLElement>("p, h1, h2, h3, legend, button, .selected-photo, .frame-option, dialog[open]")]
      .filter(el => el.checkVisibility() && el.clientWidth > 0 && !el.closest(".visually-hidden,.gallery-photo,.guest-photo"))
      .filter(el => el.scrollWidth > el.clientWidth + 4)
      .map(el => ({ element: el.tagName, class: el.className, text: el.textContent?.slice(0, 80), width: el.clientWidth, scrollWidth: el.scrollWidth }));
    const frameLabels = [...document.querySelectorAll<HTMLElement>(".frame-option > span:not(.frame-thumb):not(.selected-check)")]
      .filter(el => el.checkVisibility())
      .filter(el => {
        const parent = el.parentElement!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        return [...range.getClientRects()].some(rect => rect.left < parent.left - 1 || rect.right > parent.right + 1);
      }).map(el => el.textContent);
    const splitNames = [...document.querySelectorAll<HTMLElement>(".groom-name")].filter(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length > 1;
    }).map(el => el.textContent);
    const clippedArtwork = [...document.querySelectorAll<HTMLElement>(".art-stamp,.mini-twibbon,.canvas-empty,.kit-printable")]
      .filter(el => el.checkVisibility() && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2))
      .map(el => el.className);
    return { pageWidth: document.documentElement.scrollWidth, viewport: innerWidth, overflow, frameLabels, clippedArtwork, splitNames };
  });
  expect(result.pageWidth, `${page.url()} horizontal overflow`).toBeLessThanOrEqual(result.viewport + 1);
  expect(result.overflow, `${page.url()} clipped content`).toEqual([]);
  expect(result.frameLabels, `${page.url()} escaped frame labels`).toEqual([]);
  expect(result.clippedArtwork, `${page.url()} clipped artwork or printable content`).toEqual([]);
  expect(result.splitNames, `${page.url()} split wedding names`).toEqual([]);
}

async function expectTouchTargets(page: Page) {
  const undersized = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("button, a[href], summary, select, label:has(input[type=checkbox],input[type=radio])")]
    .filter(el => el.checkVisibility() && !el.closest(".visually-hidden,.skip-link") && !el.matches(":disabled"))
    .map(el => ({ name: el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 60), rect: el.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width < 43.5 || rect.height < 43.5)
    .map(({ name, rect }) => ({ name, width: rect.width, height: rect.height })));
  expect(undersized, `${page.url()} touch targets`).toEqual([]);
}

for (const [width, height] of viewports) {
  test(`all pages reflow at ${width} × ${height}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    await page.setViewportSize({ width, height });
    for (const route of routes) {
      await test.step(route, async () => {
        await visit(page, route);
        await expectReflow(page);
        if (width <= 844) await expectTouchTargets(page);
      });
    }
    expect(errors).toEqual([]);
  });
}

for (const width of [240, 280, 320, 640, 768, 1024]) {
  test(`all pages support 200% text at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const route of routes) {
      await test.step(route, async () => {
        await visit(page, route, 200);
        await expectReflow(page);
      });
    }
  });
}

for (const width of [280, 320, 390]) {
  test(`upload, gallery and editor controls remain usable at ${width}px and 200% text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await visit(page, `${base}/moments`, 200);
    await page.locator("#moment-photos").setInputFiles({
      name: `foto-${"kenangan".repeat(35)}.jpg`,
      mimeType: "image/jpeg",
      buffer: await readFile("public/demo/flowers.jpg"),
    });
    await expect(page.locator(".selected-photo")).toHaveCount(1);
    await expectReflow(page);
    await page.locator(".selected-photo button").click();
    await expect(page.locator(".selected-photo")).toHaveCount(0);
    await page.locator(".mobile-menu summary").click();
    await expectReflow(page);
    const menu = page.getByRole("navigation", { name: "Navigasi ponsel" });
    await expect(menu).toBeVisible();
    await expectTouchTargets(page);
    await menu.getByRole("link", { name: "Album kenangan", exact: true }).click();
    await expect(page).toHaveURL(`${base}/album`);
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    await page.getByRole("button", { name: "Foto contoh", exact: true }).click();
    await expectReflow(page);
    await page.getByRole("button", { name: "Perbesar foto demo: Di antara senja" }).click();
    await expect(page.locator("dialog[open]")).toBeVisible();
    await expectReflow(page);
    await expectTouchTargets(page);
    await page.getByRole("button", { name: "Berikutnya", exact: true }).click();
    await expectReflow(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await visit(page, `${base}/twibbon`, 200);
    for (const name of ["Ivory Garden", "Rose Arch", "Botanical Classic"]) {
      await page.getByRole("radio", { name }).check();
      await expect(page.getByRole("radio", { name })).toBeChecked();
      await expectReflow(page);
    }
    await expectTouchTargets(page);
    await page.getByRole("button", { name: "Atau coba dengan foto contoh", exact: true }).click();
    await expect(page.getByRole("button", { name: "Unduh foto PNG", exact: true })).toBeEnabled();
    const zoom = page.getByRole("slider", { name: "Perbesar foto" });
    await zoom.focus();
    await page.keyboard.press("ArrowRight");
    await expect(zoom).toHaveValue("1.05");
    await page.getByRole("button", { name: "Reset posisi", exact: true }).click();
    await expect(zoom).toHaveValue("1");
    await expectReflow(page);
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Unduh foto PNG", exact: true }).click();
    expect((await downloading).suggestedFilename()).toMatch(/botanical.*\.png$/);
    await expect(page.getByText("7 / 7 slot tersisa", { exact: true })).toBeVisible();
  });
}

test("saved photos, download and reset confirmation reflow at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 800 });
  await visit(page, `${base}/moments`, 200);
  await page.locator("#moment-photos").setInputFiles("public/demo/flowers.jpg");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Simpan 1 foto ke demo", exact: true }).click();
  await expect(page.locator(".success-box")).toBeVisible();
  await page.getByRole("link", { name: "Lihat album demo", exact: true }).click();
  await expect(page.locator(".guest-photo")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".guest-photo")).toHaveCount(1);
  await page.addStyleTag({ content: "html {font-size:200%;}" });
  await expectReflow(page);
  await page.locator(".guest-photo").click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await expectReflow(page);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Unduh foto", exact: true }).click();
  const downloaded = await downloading;
  expect(downloaded.suggestedFilename()).toBe("kenangan-demo.jpg");
  const metadata = await sharp(await readFile((await downloaded.path())!)).metadata();
  expect(metadata.format).toBe("jpeg");
  expect(Math.max(metadata.width!, metadata.height!)).toBeLessThanOrEqual(1600);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Reset album & kuota demo", exact: true }).click();
  await expectReflow(page);
  await page.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator(".guest-photo")).toHaveCount(1);
  await page.getByRole("button", { name: "Reset album & kuota demo", exact: true }).click();
  await page.getByRole("button", { name: "Hapus & reset demo", exact: true }).click();
  await expect(page.locator(".guest-photo")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Pilih foto pertama", exact: true })).toBeVisible();
  await expectReflow(page);
});

test("camera error and recovery dialog reflows in portrait and short landscape", async ({ page }) => {
  await page.addInitScript(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Responsive camera test", "NotAllowedError"));
  });
  for (const [width, height] of [[280, 653], [568, 320], [844, 390]]) {
    for (const scale of [100, 200]) {
      await page.setViewportSize({ width, height });
      await visit(page, `${base}/twibbon`, scale);
      await page.getByRole("button", { name: "Buka kamera", exact: true }).click();
      await expect(page.locator(".camera-dialog").getByRole("alert")).toBeVisible();
      await expectReflow(page);
      const bounds = await page.locator("dialog[open]").boundingBox();
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height + 1);
      await page.getByRole("button", { name: "Coba kamera lagi", exact: true }).click();
      await expect(page.locator(".camera-dialog").getByRole("alert")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Buka kamera", exact: true })).toBeFocused();
    }
  }
});

test("all printable formats and QR selections fit the compact preview", async ({ page }) => {
  for (const width of [280, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await visit(page, `${base}/kit`, 200);
    for (const format of ["Poster A4", "Kartu meja A6", "Layar TV"]) {
      await page.getByRole("radio", { name: new RegExp(format) }).check();
      for (const selection of ["Dua QR", "Momen saja", "Twibbon saja"]) {
        await page.getByRole("radio", { name: selection, exact: true }).check();
        await expect(page.locator(".kit-sheet-code img")).toHaveCount(selection === "Dua QR" ? 2 : 1);
        await expectReflow(page);
      }
    }
  }
});

test("compact pages retain accessible semantics and keyboard navigation", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const route of routes) {
    await visit(page, route, 200);
    const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(scan.violations, route).toEqual([]);
  }
  await visit(page, base);
  await page.locator(".mobile-menu summary").focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("navigation", { name: "Navigasi ponsel" });
  await expect(menu).toBeVisible();
  await page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
  await expect(menu.getByRole("link", { name: "Undangan", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(base);
});

test("unknown event has a readable recovery page", async ({ page }) => {
  for (const width of [280, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const response = await page.goto("/e/missing");
    expect(response?.status()).toBe(404);
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("main h1")).toBeVisible();
    await expectReflow(page);
    await page.getByRole("link", { name: "Buka undangan demo", exact: true }).click();
    await expect(page).toHaveURL(base);
  }
});

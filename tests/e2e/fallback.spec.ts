import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const base = "/e/alya-raka";

test("unavailable browser storage produces a recoverable error, not fake success", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { get: () => undefined }));
  await page.goto(`${base}/moments`);
  await expect(page.locator("main").getByRole("alert")).toContainText("Penyimpanan browser tidak tersedia");
  await expect(page.getByRole("button", { name: "Pilih foto", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Coba lagi", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await page.goto(`${base}/album`);
  await expect(page.getByRole("heading", { name: "Album belum bisa dibuka." })).toBeVisible();
  await page.getByRole("button", { name: "Coba lagi", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Album belum bisa dibuka." })).toBeVisible();
});

test("mobile accessibility and landscape reflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/", `${base}/moments`, `${base}/twibbon`, `${base}/album`, `${base}/display`]) {
    await page.goto(path);
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(result.violations.map(v => v.id), path).toEqual([]);
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await expect(page.getByRole("link", { name: "Buka undangan", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${base}/display`);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
});

test("keyboard operates frame picker and photo example gallery tabs", async ({ page }) => {
  await page.goto(`${base}/twibbon`);
  const ivory = page.getByRole("radio", { name: "Ivory Garden" });
  await ivory.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Rose Arch" })).toBeChecked();
  await page.goto(`${base}/album`);
  await page.getByRole("button", { name: "Foto contoh", exact: true }).click();
  await expect(page.locator(".gallery-photo")).toHaveCount(4);
  await page.getByRole("button", { name: "Perbesar foto demo: Hal-hal kecil" }).click();
  await page.getByRole("button", { name: "Tutup foto", exact: true }).click();
  await page.getByRole("button", { name: /Momen Anda/ }).click();
  await expect(page.getByRole("heading", { name: /Halaman pertamanya/ })).toBeVisible();
});

test("twibbon drag and font-loaded export work without uploading source photos", async ({ page }) => {
  const externalWrites: string[] = [];
  page.on("request", request => { if (["POST", "PUT", "PATCH"].includes(request.method())) externalWrites.push(request.url()); });
  await page.goto(`${base}/twibbon`);
  await page.locator("#twibbon-photo").setInputFiles("public/demo/flowers.jpg");
  await expect(page.getByRole("button", { name: "Unduh foto PNG" })).toBeEnabled();
  await page.locator("canvas").scrollIntoViewIfNeeded();
  const bounds = (await page.locator("canvas").boundingBox())!;
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 30, bounds.y + bounds.height / 2 + 20, { steps: 5 });
  await page.mouse.up();
  expect(Number(await page.locator("#position-x").inputValue())).toBeLessThan(50);
  await expect(page.getByRole("button", { name: "Unduh foto PNG" })).toBeEnabled();
  expect(externalWrites).toEqual([]);
});

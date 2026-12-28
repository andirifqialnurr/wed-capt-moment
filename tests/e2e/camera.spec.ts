import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import { readFile } from "node:fs/promises";

const studio = "/e/alya-raka/twibbon";
type CameraTestWindow = Window & {
  testCameraStreams: MediaStream[];
  testCameraRequests: MediaStreamConstraints[];
  resolveCameraRequest?: () => void;
};

test.use({
  permissions: ["camera"],
  launchOptions: { args: ["--use-fake-device-for-media-stream=device-count=2", "--use-fake-ui-for-media-stream"] },
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const state = window as unknown as CameraTestWindow;
    state.testCameraStreams = [];
    state.testCameraRequests = [];
    if (!navigator.mediaDevices?.getUserMedia) return;
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async constraints => {
      state.testCameraRequests.push(constraints || {});
      const stream = await original(constraints);
      state.testCameraStreams.push(stream);
      return stream;
    };
  });
});

async function openCamera(page: Page) {
  await page.getByRole("button", { name: "Buka kamera", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ambil foto", exact: true })).toBeEnabled();
  await expect.poll(() => page.locator(".camera-stage video").evaluate((video: HTMLVideoElement) => video.videoWidth > 0 && !video.paused)).toBe(true);
}

async function expectStopped(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const streams = (window as unknown as CameraTestWindow).testCameraStreams;
    return streams.length > 0 && streams.every(stream => stream.getTracks().every(track => track.readyState === "ended"));
  })).toBe(true);
}

test("camera opens after user action, captures, retakes, and exports a real twibbon", async ({ page, request }) => {
  const writes: string[] = [];
  page.on("request", req => { if (["POST", "PUT", "PATCH"].includes(req.method())) writes.push(req.url()); });
  for (const path of ["/", studio]) {
    const response = await request.get(path);
    expect(response.headers()["permissions-policy"]).toBe("camera=(self), microphone=(), geolocation=()");
  }
  await page.goto("/");
  await page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", { name: "Studio twibbon" }).click();
  expect(await page.evaluate(() => (window as unknown as CameraTestWindow).testCameraRequests.length)).toBe(0);
  await openCamera(page);
  await expect(page.locator(".camera-options input")).toBeChecked();
  await page.getByRole("checkbox", { name: "Mode cermin", exact: true }).uncheck();
  await expect(page.locator(".camera-stage video")).not.toHaveClass(/mirrored/);
  expect(await page.evaluate(() => (window as unknown as CameraTestWindow).testCameraRequests.every(c => c.audio === false))).toBe(true);
  expect(await page.evaluate(() => (window as unknown as CameraTestWindow).testCameraStreams.every(s => s.getAudioTracks().length === 0))).toBe(true);
  await page.getByRole("button", { name: "Ambil foto", exact: true }).click();
  await expect(page.locator(".camera-stage img")).toBeVisible();
  await expectStopped(page);
  await page.getByRole("button", { name: "Ambil ulang", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ambil foto", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Ambil foto", exact: true }).click();
  await page.getByRole("button", { name: "Gunakan foto", exact: true }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expectStopped(page);
  await expect(page.getByRole("button", { name: "Unduh foto PNG", exact: true })).toBeEnabled();
  await expect(page.getByText("7 / 7 slot tersisa", { exact: true })).toBeVisible();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Unduh foto PNG", exact: true }).click();
  const downloaded = await downloading;
  const info = await sharp(await readFile((await downloaded.path())!)).metadata();
  expect([info.width, info.height, info.format]).toEqual([1080, 1350, "png"]);
  expect(writes).toEqual([]);
});

test("reported alternative camera can be selected and old tracks stop", async ({ page }) => {
  await page.goto(studio);
  await openCamera(page);
  await expect(page.getByRole("button", { name: "Ganti kamera", exact: true })).toBeEnabled();
  const first = await page.evaluate(() => (window as unknown as CameraTestWindow).testCameraStreams[0].getVideoTracks()[0].getSettings().deviceId);
  await page.getByRole("button", { name: "Ganti kamera", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ambil foto", exact: true })).toBeEnabled();
  await expect.poll(() => page.evaluate(() => (window as unknown as CameraTestWindow).testCameraStreams.length)).toBe(2);
  const second = await page.evaluate(() => (window as unknown as CameraTestWindow).testCameraStreams[1].getVideoTracks()[0].getSettings().deviceId);
  expect(second).not.toBe(first);
  expect(await page.evaluate(() => (window as unknown as CameraTestWindow).testCameraStreams[0].getTracks().every(t => t.readyState === "ended"))).toBe(true);
  await page.getByRole("button", { name: "Tutup kamera", exact: true }).click();
  await expectStopped(page);
});

test("Escape and route navigation release camera tracks", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", { name: "Studio twibbon" }).click();
  await openCamera(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expectStopped(page);
  await expect(page.getByRole("button", { name: "Buka kamera", exact: true })).toBeFocused();
  await openCamera(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expectStopped(page);
});

for (const [name, message] of [["NotAllowedError", "Izin kamera"], ["NotFoundError", "tidak tersedia"], ["NotReadableError", "aplikasi lain"]]) {
  test(`camera failure ${name} explains recovery and gallery fallback`, async ({ page }) => {
    await page.addInitScript(errorName => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Camera test failure", errorName));
    }, name);
    await page.goto(studio);
    await page.getByRole("button", { name: "Buka kamera", exact: true }).click();
    await expect(page.locator(".camera-dialog").getByRole("alert")).toContainText(message);
    await page.getByRole("button", { name: "Coba kamera lagi", exact: true }).click();
    await expect(page.locator(".camera-dialog").getByRole("alert")).toContainText(message);
    const choosing = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Pilih dari galeri", exact: true }).click();
    const chooser = await choosing;
    await chooser.setFiles("public/demo/flowers.jpg");
    await expect(page.getByRole("button", { name: "Unduh foto PNG", exact: true })).toBeEnabled();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  });
}

test("late camera permission after closing is immediately released", async ({ page }) => {
  await page.addInitScript(() => {
    const previous = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async constraints => {
      const result = await previous(constraints);
      await new Promise<void>(resolve => { (window as unknown as CameraTestWindow).resolveCameraRequest = resolve; });
      return result;
    };
  });
  await page.goto(studio);
  await page.getByRole("button", { name: "Buka kamera", exact: true }).click();
  await expect.poll(() => page.evaluate(() => !!(window as unknown as CameraTestWindow).resolveCameraRequest)).toBe(true);
  await page.getByRole("button", { name: "Tutup kamera", exact: true }).click();
  await page.evaluate(() => (window as unknown as CameraTestWindow).resolveCameraRequest?.());
  await expectStopped(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("insecure context blocks capture and explains HTTPS or gallery", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "isSecureContext", { value: false }));
  await page.goto(studio);
  await page.getByRole("button", { name: "Buka kamera", exact: true }).click();
  await expect(page.locator(".camera-dialog").getByRole("alert")).toContainText("HTTPS atau localhost");
  expect(await page.evaluate(() => (window as unknown as CameraTestWindow).testCameraRequests.length)).toBe(0);
});

test("missing media API has a gallery fallback", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: undefined }));
  await page.goto(studio);
  await page.getByRole("button", { name: "Buka kamera", exact: true }).click();
  await expect(page.locator(".camera-dialog").getByRole("alert")).toContainText("belum menyediakan akses kamera");
  await page.setViewportSize({ width: 320, height: 900 });
  await page.addStyleTag({ content: "html {font-size:200%;}" });
  expect(await page.locator(".camera-dialog").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  expect(await page.locator(".camera-placeholder").evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await page.getByRole("button", { name: "Tutup kamera", exact: true }).click();
});

test("hidden page and disconnected track stop camera without automatic restart", async ({ page }) => {
  await page.goto(studio);
  await openCamera(page);
  await page.evaluate(() => (window as unknown as CameraTestWindow).testCameraStreams[0].getVideoTracks()[0].dispatchEvent(new Event("ended")));
  await expect(page.locator(".camera-dialog").getByRole("alert")).toContainText("Kamera terputus");
  await expectStopped(page);
  await page.getByRole("button", { name: "Coba kamera lagi", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ambil foto", exact: true })).toBeEnabled();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expectStopped(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("camera dialog reflows and passes accessibility in live and review states", async ({ page }) => {
  await page.goto(studio);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await openCamera(page);
    expect(await page.locator(".camera-dialog").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    for (const review of [false, true]) {
      if (review) await page.getByRole("button", { name: "Ambil foto", exact: true }).click();
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), `${width} ${review}`).toEqual([]);
    }
    await page.getByRole("button", { name: "Tutup kamera", exact: true }).click();
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.addStyleTag({ content: "html {font-size:200%;}" });
  await openCamera(page);
  expect(await page.locator(".camera-dialog").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.getByRole("button", { name: "Tutup kamera", exact: true }).click();
});

test("camera capture and review stay visible in short landscape", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, height] of [[568, 320], [844, 390]]) {
    for (const scale of [100, 200]) {
      await page.setViewportSize({ width, height });
      await page.goto(studio);
      await page.addStyleTag({ content: `html {font-size:${scale}%;}` });
      await openCamera(page);
      await expect(page.locator(".camera-dialog")).toHaveCSS("display", "grid");
      await expect(page.locator(".camera-stage video")).toBeInViewport({ ratio: 1 });
      expect(await page.locator(".camera-dialog").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await page.getByRole("button", { name: "Ambil foto", exact: true }).click();
      await expect(page.locator(".camera-stage img")).toBeInViewport({ ratio: 1 });
      await expectStopped(page);
      await page.getByRole("button", { name: "Gunakan foto", exact: true }).click();
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Unduh foto PNG", exact: true })).toBeEnabled();
    }
  }
});

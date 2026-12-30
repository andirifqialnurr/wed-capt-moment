import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import QRCode from "qrcode";
import type { AdminSession } from "../../src/lib/admin";

const eventId = "00000000-0000-4000-8000-000000000001";
const factorId = "00000000-0000-4000-8000-000000000002";
const ready = (connected = false, available = true): AdminSession => ({ stage: "ready", driveAvailable: available, events: [{ id: eventId, slug: "alya-raka", title: "Acara fixture pengujian", role: "owner", driveConnected: connected, connectedAt: connected ? new Date(0).toISOString() : null, mediaUploadAvailable: false }] });

async function fixture(page: Page, initial: AdminSession = { stage: "login" }) {
  let session = initial;
  let unavailable = false;
  let disconnectFails = false;
  const calls: { path: string; body: Record<string, string> }[] = [];
  await page.route("**/api/admin/**", async route => {
    const path = new URL(route.request().url()).pathname.replace("/api/admin/", "");
    const body = route.request().postDataJSON() || {};
    calls.push({ path, body });
    const reply = (data: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "Cache-Control": "private, no-store" }, body: JSON.stringify(status === 200 ? { data, requestId: "fixture" } : data) });
    if (unavailable) return reply({ code: "ADMIN_UNAVAILABLE", message: "Panel pengelola belum tersedia. Periksa konfigurasi layanan admin." }, 503);
    if (path === "session") return reply(session);
    if (path === "login") {
      if (body.password !== "fixture-only-password") return reply({ code: "ADMIN_LOGIN_REJECTED", message: "Email atau kata sandi tidak sesuai, atau akun belum dapat masuk." }, 401);
      session = { stage: "mfa", factors: [] }; return reply({ signedIn: true });
    }
    if (path === "logout") { session = { stage: "login" }; return reply({ signedOut: true }); }
    if (path === "mfa/enroll") {
      session = { stage: "mfa", factors: [{ id: factorId, verified: false }] };
      return reply({ factorId, manualKey: "JBSWY3DPEHPK3PXP", qr: await QRCode.toDataURL("otpauth://totp/Fixture?secret=JBSWY3DPEHPK3PXP&issuer=Fixture", { width: 320 }) });
    }
    if (path === "mfa/verify") {
      if (body.code !== "123456") return reply({ code: "MFA_CODE_REJECTED", message: "Kode autentikator belum sesuai. Gunakan kode terbaru dan periksa jam perangkat." }, 401);
      session = ready(); return reply({ verified: true });
    }
    if (path === "drive/connect") return reply({ authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?state=fixture-ui-state" });
    if (path === "drive/disconnect") {
      if (disconnectFails) return reply({ code: "ADMIN_UNAVAILABLE", message: "Koneksi belum dapat diputus. Coba kembali." }, 503);
      session = ready(false); return reply({ driveConnected: false, credentialCleanupPending: true });
    }
    return reply({ code: "NOT_FOUND", message: "Fixture endpoint missing" }, 404);
  });
  return { calls, setSession: (value: AdminSession) => { session = value; }, setUnavailable: (value: boolean) => { unavailable = value; }, setDisconnectFails: (value: boolean) => { disconnectFails = value; } };
}
async function accessible(page: Page) {
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
}
async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
}

test("unconfigured server is honest and never offers a fake login or upload", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Login belum tersedia" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Masuk ke panel" })).toHaveCount(0);
  await page.getByRole("button", { name: "Periksa ulang layanan admin" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("belum tersedia");
  await expect(page).toHaveTitle("Pengelola acara | Wed Cap Moment");
  await accessible(page); await noOverflow(page);
  await page.getByRole("link", { name: "Kembali ke demo undangan" }).click();
  await expect(page).toHaveURL("/");
  expect(errors).toEqual([]);
});

test("header, wordmark and privacy links navigate to existing pages", async ({ page }) => {
  await fixture(page);
  for (const name of ["Wed Cap Moment", "Lihat demo undangan"]) {
    await page.goto("/admin");
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL("/");
  }
  await page.goto("/admin");
  await page.getByRole("link", { name: "Privasi & penyimpanan", exact: true }).click();
  await expect(page).toHaveURL("/privasi");
  await expect(page.getByRole("heading", { name: "Area pengelola", exact: true })).toBeVisible();
});

test("password login, local MFA QR, invalid OTP, verification and logout have real requests", async ({ page }) => {
  const api = await fixture(page);
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Masuk sebagai pengelola" })).toBeVisible();
  if (test.info().project.name === "admin-chromium") await page.screenshot({ path: ".artifacts/admin/fixture-login-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "Masuk ke panel" }).click();
  expect(api.calls.filter(call => call.path === "login")).toHaveLength(0);
  await page.getByLabel("Email akun pengelola").fill("operator@fixture.invalid");
  await page.getByLabel("Kata sandi", { exact: true }).fill("incorrect-fixture");
  await page.getByRole("button", { name: "Masuk ke panel" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Email atau kata sandi");
  await expect(page.getByLabel("Kata sandi", { exact: true })).toHaveValue("");
  await page.getByLabel("Kata sandi", { exact: true }).fill("fixture-only-password");
  await page.getByRole("button", { name: "Masuk ke panel" }).click();
  await expect(page.getByRole("heading", { name: "Siapkan autentikator" })).toBeVisible();
  await page.getByRole("button", { name: "Tampilkan QR autentikator" }).click();
  const image = page.getByRole("img", { name: /QR penyiapan/ });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBe(320);
  await page.getByText("Gunakan kunci manual", { exact: true }).click();
  await expect(page.getByText("JBSWY3DPEHPK3PXP", { exact: true })).toBeVisible();
  await page.getByText("Gunakan kunci manual", { exact: true }).click();
  await expect(page.getByText("JBSWY3DPEHPK3PXP", { exact: true })).not.toBeVisible();
  await page.getByText("Gunakan kunci manual", { exact: true }).click();
  await accessible(page);
  await page.getByLabel("Kode autentikator", { exact: true }).fill("000000");
  await page.getByRole("button", { name: "Verifikasi dan buka panel" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Kode autentikator belum sesuai");
  await page.getByLabel("Kode autentikator", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Verifikasi dan buka panel" }).click();
  await expect(page.getByRole("heading", { name: "Drive penyelenggara" })).toBeVisible();
  await expect(page.getByText("Drive belum dihubungkan", { exact: true })).toBeVisible();
  expect(api.calls.some(call => call.path === "mfa/verify" && call.body.factorId === factorId)).toBe(true);
  if (test.info().project.name === "admin-chromium") await page.screenshot({ path: ".artifacts/admin/fixture-drive-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "Keluar dari panel" }).click();
  await expect(page.getByRole("heading", { name: "Masuk sebagai pengelola" })).toBeVisible();
  expect(api.calls.some(call => call.path === "logout")).toBe(true);
  expect(errors).toEqual([]);
});

test("existing MFA factors are keyboard-operable and event access is explicit", async ({ page }) => {
  const api = await fixture(page, { stage: "mfa", factors: [{ id: factorId, verified: true }] });
  await page.goto("/admin");
  await expect(page.getByLabel("Autentikator terdaftar")).toBeVisible();
  await page.getByLabel("Kode autentikator", { exact: true }).fill("123456");
  await page.getByLabel("Kode autentikator", { exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "Drive penyelenggara" })).toBeVisible();
  api.setSession({ stage: "denied" });
  await page.getByRole("button", { name: "Muat ulang status koneksi" }).click();
  await expect(page.getByRole("heading", { name: "Akun belum mendapat acara" })).toBeVisible();
  await page.getByRole("button", { name: "Periksa kembali penugasan" }).click();
  await expect(page.getByRole("heading", { name: "Akun belum mendapat acara" })).toBeVisible();
  await accessible(page);
});

test("OAuth action navigates to the mocked Google page, with no actual Google request", async ({ page }) => {
  await fixture(page, ready());
  await page.route("https://accounts.google.com/**", route => route.fulfill({ status: 200, contentType: "text/plain", body: "Google OAuth fixture only. No real Google login." }));
  await page.goto("/admin");
  await page.getByRole("button", { name: "Hubungkan Google Drive", exact: true }).click();
  await expect(page).toHaveURL("https://accounts.google.com/o/oauth2/v2/auth?state=fixture-ui-state");
  await expect(page.locator("body")).toContainText("fixture only");
});

test("success query cannot invent a connected status; empty/configuration states are actionable", async ({ page }) => {
  const api = await fixture(page, ready(false, false));
  await page.goto("/admin?drive=connected");
  await expect(page.getByText("Drive belum dihubungkan", { exact: true })).toBeVisible();
  await expect(page.getByText("Izin Drive tersimpan", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hubungkan Google Drive", exact: true })).toBeDisabled();
  await expect(page.getByText(/Konfigurasi koneksi Drive permanen belum lengkap/)).toBeVisible();
  await page.goto("/admin?drive=DRIVE_SECRET_FAILED");
  await expect(page.getByRole("status").filter({ hasText: "Kode hasil: DRIVE_SECRET_FAILED" })).toBeVisible();
  api.setSession({ stage: "ready", events: [], driveAvailable: true });
  await page.getByRole("button", { name: "Muat ulang status koneksi" }).click();
  await expect(page.getByText(/Belum ada acara yang dapat dibuka/)).toBeVisible();
  api.setUnavailable(true);
  await page.getByRole("button", { name: "Muat ulang status koneksi" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Panel pengelola belum tersedia");
  api.setUnavailable(false); api.setSession(ready());
  await page.getByRole("button", { name: "Muat ulang status koneksi" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await accessible(page);
});

test("disconnect confirms, restores focus, exposes errors inside the modal and changes server status", async ({ page }) => {
  const api = await fixture(page, ready(true));
  await page.goto("/admin");
  const trigger = page.getByRole("button", { name: "Putuskan koneksi aplikasi", exact: true });
  await trigger.click();
  const modal = page.getByRole("dialog");
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).not.toBeVisible(); await expect(trigger).toBeFocused();
  await trigger.click();
  await modal.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(trigger).toBeFocused();
  await trigger.click(); api.setDisconnectFails(true);
  await modal.getByRole("button", { name: "Putuskan dari aplikasi", exact: true }).click();
  await expect(modal.getByRole("alert")).toContainText("belum dapat diputus");
  await expect(modal.getByRole("alert")).toBeFocused();
  await accessible(page);
  api.setDisconnectFails(false);
  await modal.getByRole("button", { name: "Putuskan dari aplikasi", exact: true }).click();
  await expect(modal).not.toBeVisible();
  await expect(page.getByText("Drive belum dihubungkan", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Credential menunggu cleanup");
  await expect(page.getByRole("button", { name: "Hubungkan Google Drive", exact: true })).toBeFocused();
});

for (const width of [240, 280, 390, 768, 1024, 1920]) test(`admin states reflow at ${width}px with 200% text`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  const api = await fixture(page, { stage: "login" });
  await page.goto("/admin");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await expect(page.getByRole("button", { name: "Masuk ke panel" })).toBeVisible();
  await noOverflow(page);
  api.setSession({ stage: "mfa", factors: [] });
  await page.reload(); await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await page.getByRole("button", { name: "Tampilkan QR autentikator" }).click();
  await page.getByText("Gunakan kunci manual", { exact: true }).click();
  await expect(page.getByText("JBSWY3DPEHPK3PXP", { exact: true })).toBeVisible(); await noOverflow(page);
  api.setSession(ready(true));
  await page.reload(); await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await expect(page.getByRole("button", { name: "Putuskan koneksi aplikasi", exact: true })).toBeVisible();
  if (width === 390 && test.info().project.name === "admin-chromium") await page.screenshot({ path: ".artifacts/admin/fixture-drive-mobile-text-200.png", fullPage: true });
  await page.getByRole("button", { name: "Putuskan koneksi aplikasi", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible(); await noOverflow(page);
  const overflow = await page.getByRole("dialog").evaluate(element => element.scrollWidth > element.clientWidth + 1);
  expect(overflow).toBe(false);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Putuskan koneksi aplikasi", exact: true })).toBeFocused();
});

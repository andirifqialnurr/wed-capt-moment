import { describe, expect, it } from "vitest";
import { cropRect, MAX_FILE_BYTES, validateImageFile } from "../../src/lib/images";
import { event, qrTarget } from "../../src/lib/event";

describe("image constraints", () => {
  it.each(["image/jpeg", "image/png", "image/webp"])("accepts a nonempty %s file", type => {
    expect(validateImageFile({ type, size: 1000 })).toBeNull();
  });
  it("rejects unsupported, oversized, and empty files", () => {
    expect(validateImageFile({ type: "image/heic", size: 100 })).toContain("HEIC");
    expect(validateImageFile({ type: "image/jpeg", size: MAX_FILE_BYTES + 1 })).toContain("10 MiB");
    expect(validateImageFile({ type: "image/png", size: 0 })).toContain("kosong");
  });
  it.each([[1600, 900], [900, 1600], [1080, 1350]])("crop covers the export for %i x %i", (width, height) => {
    for (const zoom of [1, 1.5, 3]) {
      for (const position of [0, 50, 100]) {
        const crop = cropRect(width, height, zoom, position, position);
        expect(crop.x).toBeLessThanOrEqual(0);
        expect(crop.y).toBeLessThanOrEqual(0);
        expect(crop.x + crop.width).toBeGreaterThanOrEqual(1080);
        expect(crop.y + crop.height).toBeGreaterThanOrEqual(1350);
      }
    }
  });
});

describe("event routes", () => {
  it("has two different QR destinations for the same event", () => {
    expect(qrTarget("moments", "https://wedding.example")).toBe(`https://wedding.example/q/${event.publicId}/moments`);
    expect(qrTarget("twibbon", "https://wedding.example")).toBe(`https://wedding.example/q/${event.publicId}/twibbon`);
    expect(qrTarget("moments")).not.toBe(qrTarget("twibbon"));
  });
});

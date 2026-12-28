import { describe, expect, it } from "vitest";
import { kitPrintStyle, normalizeQrOrigin, qrOriginKind } from "../../src/lib/event-kit";

describe("event kit QR origin", () => {
  it.each([
    ["  http://192.168.1.10:3000/  ", "http://192.168.1.10:3000"],
    ["https://wedding.example", "https://wedding.example"],
    ["http://localhost:3000", "http://localhost:3000"],
  ])("normalizes %s without inventing a domain", (input, output) => {
    expect(normalizeQrOrigin(input)).toBe(output);
  });
  it.each([
    "not a url", "javascript:alert(1)", "file:///tmp/test", "ftp://example.com", "https://user:pass@example.com",
    "https://example.com/photo", "https://example.com/?token=secret", "https://example.com/#upload",
  ])("rejects unsupported or non-origin input %s", input => {
    expect(() => normalizeQrOrigin(input)).toThrow();
  });
  it("classifies loopback separately from other HTTP and HTTPS hosts", () => {
    expect(qrOriginKind("http://localhost:3000")).toBe("loopback");
    expect(qrOriginKind("http://127.0.0.1:3000")).toBe("loopback");
    expect(qrOriginKind("http://[::1]:3000")).toBe("loopback");
    expect(qrOriginKind("http://192.168.1.10:3000")).toBe("http");
    expect(qrOriginKind("https://wedding.example")).toBe("https");
  });
});

describe("paper sizes", () => {
  it("uses explicit A6 dimensions and isolates printed content", () => {
    expect(kitPrintStyle("poster")).toContain("size: A4 portrait");
    expect(kitPrintStyle("table")).toContain("size: 148mm 105mm");
    expect(kitPrintStyle("table")).toContain("height: 105mm");
    expect(kitPrintStyle("screen")).toContain("size: A4 landscape");
    expect(kitPrintStyle("poster")).toContain(".kit-page .no-print { display: none !important;");
  });
});

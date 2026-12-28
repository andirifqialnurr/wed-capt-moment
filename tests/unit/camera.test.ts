import { describe, expect, it, vi } from "vitest";
import { cameraConstraints, cameraErrorMessage, stopCameraStream } from "../../src/lib/camera";

describe("camera permission and errors", () => {
  it("requests video only, preferring the front camera", () => {
    expect(cameraConstraints()).toEqual({ audio: false, video: { facingMode: { ideal: "user" }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
  });
  it("selects a reported camera by exact ID without requesting microphone", () => {
    expect(cameraConstraints("camera-back")).toEqual({ audio: false, video: { deviceId: { exact: "camera-back" }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
  });
  it.each([
    ["NotAllowedError", "Izin kamera"],
    ["NotFoundError", "tidak tersedia"],
    ["NotReadableError", "aplikasi lain"],
    ["OverconstrainedError", "tidak tersedia"],
  ])("gives an actionable message for %s", (name, text) => {
    expect(cameraErrorMessage({ name })).toContain(text);
    expect(cameraErrorMessage({ name })).toContain("galeri");
  });
  it("has a fallback for unknown failures", () => {
    expect(cameraErrorMessage(null)).toContain("Coba lagi");
  });
  it("stops every track and accepts a missing stream", () => {
    const one = vi.fn(), two = vi.fn();
    stopCameraStream({ getTracks: () => [{ stop: one }, { stop: two }] } as unknown as MediaStream);
    stopCameraStream(null);
    expect(one).toHaveBeenCalledOnce();
    expect(two).toHaveBeenCalledOnce();
  });
});

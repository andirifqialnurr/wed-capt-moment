import { expect, test } from "vitest";
import sharp from "sharp";
import { normalizeImage, MAX_OUTPUT_BYTES, MAX_THUMBNAIL_BYTES } from "../../src/server/media/normalize";
import { MAX_INPUT_BYTES } from "../../src/server/contracts";

const image = () => sharp({ create: { width: 80, height: 40, channels: 4, background: "#93615e80" } });
test.each(["jpeg", "png", "webp"] as const)("%s is decoded and re-encoded to metadata-free JPEG", async format => {
  const input = await image()[format]().toBuffer();
  const result = await normalizeImage(input, `image/${format}`);
  expect(result.mimeType).toBe("image/jpeg");
  expect(result.width).toBe(80); expect(result.height).toBe(40);
  expect(result.bytes).toBeLessThanOrEqual(MAX_OUTPUT_BYTES);
  expect(result.thumbnailBytes).toBeLessThanOrEqual(MAX_THUMBNAIL_BYTES);
  const metadata = await sharp(result.photo).metadata();
  expect(metadata.format).toBe("jpeg"); expect(metadata.exif).toBeUndefined(); expect(metadata.xmp).toBeUndefined(); expect(metadata.icc).toBeUndefined();
  expect((await sharp(result.thumbnail).metadata()).width).toBeLessThanOrEqual(480);
});
test("large dimensions shrink without enlarging small inputs", async () => {
  const input = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "white" } }).png().toBuffer();
  const result = await normalizeImage(input, "image/png");
  expect([result.width, result.height]).toEqual([2560, 1280]);
});
test("EXIF orientation is applied and metadata is not copied", async () => {
  const input = await image().jpeg().withMetadata({ orientation: 6 }).withExifMerge({ IFD0: { Artist: "fixture metadata", Copyright: "fixture" } }).toBuffer();
  expect((await sharp(input).metadata()).exif).toBeDefined();
  const result = await normalizeImage(input, "image/jpeg");
  expect([result.width, result.height]).toEqual([40, 80]);
  expect((await sharp(result.photo).metadata()).exif).toBeUndefined();
  expect(result.photo.includes(Buffer.from("fixture metadata"))).toBe(false);
});
test.each([Buffer.alloc(0), Buffer.alloc(MAX_INPUT_BYTES + 1)])("empty/oversized input is rejected before decoding", async input => {
  await expect(normalizeImage(input, "image/jpeg")).rejects.toMatchObject({ code: "IMAGE_SIZE" });
});
test.each([Buffer.from("not an image"), Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")])("unsupported content cannot be disguised as JPEG", async input => {
  await expect(normalizeImage(input, "image/jpeg")).rejects.toMatchObject({ code: "IMAGE_TYPE" });
});
test("declared MIME cannot replace signature validation", async () => {
  await expect(normalizeImage(await image().png().toBuffer(), "image/jpeg")).rejects.toMatchObject({ code: "IMAGE_TYPE" });
});
test("truncated data produces a bounded public error", async () => {
  const error = await normalizeImage(Buffer.from([255, 216, 255, 0, 0, 0]), "image/jpeg").catch(error => error);
  expect(error.code).toBe("IMAGE_INVALID");
  expect(error.message).not.toMatch(/vips|buffer|stack/i);
});
test("APNG animation control chunks are refused", async () => {
  const input = await image().png().toBuffer();
  const chunk = Buffer.alloc(20); chunk.writeUInt32BE(8); chunk.write("acTL", 4);
  const animated = Buffer.concat([input.subarray(0, 33), chunk, input.subarray(33)]);
  await expect(normalizeImage(animated, "image/png")).rejects.toMatchObject({ code: "IMAGE_ANIMATED" });
});
test("pixel limit prevents decoding oversized canvases", async () => {
  const input = await sharp({ create: { width: 10000, height: 5000, channels: 3, background: "white" } }).png().toBuffer();
  await expect(normalizeImage(input, "image/png")).rejects.toMatchObject({ code: "IMAGE_INVALID" });
});

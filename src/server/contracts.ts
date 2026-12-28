import { z } from "zod";

export const PHOTO_LIMIT = 7;
export const MAX_INPUT_BYTES = 10 * 1024 * 1024;
export const RESERVATION_BYTES = 14 * 1024 * 1024;
export const RESERVATION_SECONDS = 15 * 60;
export const CONSENT_VERSION = "photo-sharing-v1";
export const slugSchema = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const keySchema = z.string().regex(/^[A-Za-z0-9_-]{16,128}$/);
export const reserveSchema = z.object({
  consentVersion: z.literal(CONSENT_VERSION),
  files: z.array(z.object({
    name: z.string().trim().min(1).max(255).refine(value => !/[\x00-\x1f\x7f/\\]/.test(value)),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    size: z.number().int().min(1).max(MAX_INPUT_BYTES),
    source: z.enum(["photo", "twibbon"]),
  }).strict()).min(1).max(PHOTO_LIMIT),
}).strict();
export const validatedImageSchema = z.object({
  bytes: z.number().int().min(1).max(3 * 1024 * 1024),
  width: z.number().int().min(1).max(2560),
  height: z.number().int().min(1).max(2560),
}).strict();
export type ReservationInput = z.infer<typeof reserveSchema>;

// Devices (local-first design §5.4, §6.6, §9.1): POST devices registers the
// device the session runs on, PATCH devices/[id] renames it, DELETE
// devices/[id] revokes it (its sessions go at once). What the server keeps of
// a device is metadata; the roster other devices trust is an encrypted record.
import { z } from "zod";
import { timestampSchema } from "../domain/common";
import { TAG_MAX, tooLong } from "../domain/messages";
import { idSchema } from "../domain/primitives";
import { publicKeySchema } from "./relay";

/** A data home is Android only (design §8.1); the web always syncs. */
export const DEVICE_PLATFORMS = ["android", "web"] as const;
export const devicePlatformSchema = z.enum(DEVICE_PLATFORMS);
export type DevicePlatform = z.infer<typeof devicePlatformSchema>;

/** _Pixel 8_, _Firefox sur Mac_: editable (_Nom de l’appareil_). */
export const DEVICE_LABEL_MAX = TAG_MAX;
export const deviceLabelSchema = z
  .string()
  .trim()
  .min(1)
  .max(DEVICE_LABEL_MAX, { message: tooLong(DEVICE_LABEL_MAX) });

/**
 * A label a device or a person sends now: one line of visible text. Control
 * characters, line separators and the marks that reorder text are refused,
 * so a name can't pass for another where devices are listed. Answers keep
 * `deviceLabelSchema`: a name stored earlier still reads.
 */
export const newDeviceLabelSchema = deviceLabelSchema.refine(
  (label) => !/[\p{Cc}\u2028-\u202e\u2066-\u2069]/u.test(label),
);

/** 409 `conflict` of `POST devices` at the Pocket's limit (09-content, proposed). */
export const tooManyDevicesMessage = (max: number): string =>
  `Ton Pocket a déjà ${max} appareils. Retires-en un pour ajouter celui-ci.`;

/** The app's version string (`1.0.0 (1119)`), or null when unknown. */
export const appVersionSchema = z.string().trim().min(1).max(40).nullable();

/** One device, as `GET me` lists it. */
export const deviceSchema = z.object({
  id: idSchema,
  platform: devicePlatformSchema,
  label: deviceLabelSchema,
  /** X25519, base64url: what pairing and rotation wrap keys to. */
  publicKey: publicKeySchema,
  appVersion: appVersionSchema,
  createdAt: timestampSchema,
  lastSeenAt: timestampSchema,
  revokedAt: timestampSchema.nullable(),
  /**
   * Set when Cloud Sync was turned off with another device as the data home
   * (design §8.3): this device's copy froze then. It can't be picked as the
   * home again until it pairs anew (a new device). Null or absent otherwise.
   */
  stoppedAt: timestampSchema.nullable().optional(),
  /**
   * The device has pulled every record the relay holds (its pull position is
   * the relay's newest seq). Turning sync off picks only a home that is
   * caught up (§8.3 step 1); `POST pocket/sync-mode {local}` refuses one
   * that isn't with 409 `home_not_caught_up`. Absent reads as caught up.
   */
  caughtUp: z.boolean().optional(),
});
export type Device = z.infer<typeof deviceSchema>;

/** `POST devices`: registers this device and ties the session to it (201). */
export const deviceRegisterRequestSchema = z.object({
  platform: devicePlatformSchema,
  label: newDeviceLabelSchema,
  publicKey: publicKeySchema,
  appVersion: appVersionSchema.default(null),
});
export type DeviceRegisterRequest = z.input<typeof deviceRegisterRequestSchema>;

/** `PATCH devices/[id]`: _Renommer_. */
export const deviceUpdateRequestSchema = z.object({
  label: newDeviceLabelSchema,
});
export type DeviceUpdateRequest = z.infer<typeof deviceUpdateRequestSchema>;

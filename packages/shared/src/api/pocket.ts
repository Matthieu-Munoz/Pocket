// The data home (local-first design §8): POST pocket/sync-mode turns Cloud
// Sync on or off, POST pocket/home makes this device the home ("start fresh
// here", §8.4). The server knows only the mode, the home device and the key
// epoch (§9.1).
import { z } from "zod";
import { timestampSchema } from "../domain/common";
import { idSchema } from "../domain/primitives";
import { deviceLabelSchema, devicePlatformSchema } from "./devices";
import { epochSchema, keyProofSchema } from "./relay";

/** `cloud`: every paired device and the server's ciphertext; `local`: the home device only. */
export const SYNC_MODES = ["cloud", "local"] as const;
export const syncModeSchema = z.enum(SYNC_MODES);
export type SyncMode = z.infer<typeof syncModeSchema>;

/** What a device needs to show the data-home popup (§8.4): platform, label, last seen. */
export const homeDeviceSchema = z.object({
  id: idSchema,
  platform: devicePlatformSchema,
  label: deviceLabelSchema,
  lastSeenAt: timestampSchema,
  /**
   * The relay `seq` the home had pulled up to. In `POST pocket/sync-mode
   * {local}`'s answer, read as the server deleted its copy: a device that
   * isn't the home keeps its own changes pushed past it
   * (`LocalStore.keepOwnUnsent`). Absent from an older server.
   */
  pulledSeq: z.number().int().nonnegative().optional(),
});
export type HomeDevice = z.infer<typeof homeDeviceSchema>;

/**
 * The Pocket as its devices see it. `id` is part of every record's AAD.
 * `pendingKeyEpoch`: a rotation began (keys/rotate `begin`) and isn't
 * committed yet; both epochs are kept meanwhile. `homeDevice` is always null
 * with `cloud`; with `local`, null means no live device is the home: any
 * Android device may become it (`POST pocket/home`).
 */
export const pocketInfoSchema = z
  .object({
    id: idSchema,
    syncMode: syncModeSchema,
    homeDevice: homeDeviceSchema.nullable(),
    keyEpoch: epochSchema,
    pendingKeyEpoch: epochSchema.nullable(),
  })
  .refine((p) => p.syncMode === "local" || p.homeDevice === null);
export type PocketInfo = z.infer<typeof pocketInfoSchema>;

/**
 * `POST pocket/sync-mode`. Off names the device that keeps the data (§8.3
 * step 1; Android, online and caught up); on comes from the home device only
 * (§8.2).
 */
export const syncModeRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("cloud"),
    /** Of the home's key: it becomes the Pocket's. */
    proof: keyProofSchema.optional(),
  }),
  z.object({
    mode: z.literal("local"),
    homeDeviceId: idSchema,
    /**
     * Of the Pocket's key; or, from a former home that names itself, of the
     * key it had as the home (_Garder les données de cet appareil_).
     */
    proof: keyProofSchema.optional(),
  }),
]);
export type SyncModeRequest = z.infer<typeof syncModeRequestSchema>;

/**
 * `POST pocket/home`: `proof` is of the key this device keeps its budget
 * with. Whenever another key becomes the Pocket's this way (or through
 * `sync-mode`), the server raises `keyEpoch`: the answer's epoch is the
 * one to use, so two keys never share a number.
 */
export const pocketHomeRequestSchema = z.object({ proof: keyProofSchema });
export type PocketHomeRequest = z.infer<typeof pocketHomeRequestSchema>;

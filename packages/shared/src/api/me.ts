// GET me (local-first design §5.4, Account): the user, their Pocket (sync
// mode, home device, key epoch) and its devices. POST me/delete asks for the
// account's deletion (30 days, cancelled by signing back in).
import { z } from "zod";
import { idSchema } from "../domain/primitives";
import { userSchema } from "./auth";
import { deviceSchema } from "./devices";
import { pocketInfoSchema } from "./pocket";

export const meResponseSchema = z.object({
  user: userSchema,
  pocket: pocketInfoSchema,
  /** Every device of the Pocket, revoked ones included (`revokedAt`). */
  devices: z.array(deviceSchema),
  /** The device this session registered (`POST devices`), or null before it has. */
  deviceId: idSchema.nullable(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

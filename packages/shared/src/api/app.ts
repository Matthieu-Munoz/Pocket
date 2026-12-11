// GET app/release (Phase 6, in-app update): the APK published at /pocket.apk,
// as `deploy/publish-apk.sh` records it beside the file (`pocket.apk.json`).
import { z } from "zod";
import { timestampSchema } from "../domain/common";

export const appReleaseSchema = z.object({
  /** Android `versionCode`: the number of commits on the built commit. */
  versionCode: z.int().min(1),
  /** Android `versionName` (`0.1.0`). */
  versionName: z.string().min(1),
  /** The built commit, as `/api/health` reports it. */
  commit: z.string().regex(/^[0-9a-f]{7,40}$/),
  /** SHA-256 of the APK, lower-case hex. */
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  /** Bytes. */
  size: z.int().positive(),
  publishedAt: timestampSchema,
});
export type AppRelease = z.infer<typeof appReleaseSchema>;

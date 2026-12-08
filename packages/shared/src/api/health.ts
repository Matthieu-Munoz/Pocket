import { z } from "zod";

/** Response of GET /api/health, used by web and mobile to check the backend. */
export const healthSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  db: z.enum(["ok", "down"]),
  version: z.string(),
  time: z.string(),
});

export type Health = z.infer<typeof healthSchema>;

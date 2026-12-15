import { z } from "zod";
export const commandSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("account"),
    id: z.uuid(),
    op: z.enum([
      "suspend",
      "restore",
      "request_delete",
      "cancel_delete",
      "end_session",
      "end_all",
    ]),
    session: z.uuid().optional(),
    reason: z.enum(["support", "security", "verified_request"]),
  }),
  z.object({
    type: z.literal("registration"),
    mode: z.enum(["invite", "closed", "open"]),
    capacity: z.int().min(0).max(10000000),
    revision: z.int().positive(),
  }),
  z.object({
    type: z.literal("approval"),
    email: z.email().max(254).toLowerCase(),
    allow: z.boolean(),
  }),
  z.object({ type: z.literal("add_key") }),
  z.object({ type: z.literal("remove_key"), id: z.string().min(1).max(2048) }),
]);
export type Command = z.infer<typeof commandSchema>;
export function pathFor(c: Command) {
  switch (c.type) {
    case "account":
      return `users/${c.id}/actions`;
    case "registration":
      return "registration";
    case "approval":
      return "approvals";
    default:
      return "auth/keys";
  }
}

// Query-string values: what a client passes (typed) and what the server parses
// from `URLSearchParams` (strings) are both accepted.
import { z } from "zod";
// Installs the French default message (a query only a broken client sends).
import "../domain/messages";

/** An integer: `1290` or `"1290"`. */
export const queryIntSchema = z
  .union([z.int(), z.string().regex(/^-?\d+$/)])
  .transform(Number)
  .pipe(z.int());

/** `"true"` or `"false"`. */
export const queryBoolSchema = z
  .enum(["true", "false"])
  .transform((v) => v === "true");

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

/**
 * One value or several: `?lineId=a&lineId=b` (the server reads a repeated
 * key as a list, the typed client writes an array that way), always a list
 * once parsed.
 */
export function queryListSchema<T extends z.ZodType>(item: T) {
  return z
    .union([item, z.array(item).min(1)])
    .transform((v): z.output<T>[] =>
      Array.isArray(v) ? (v as z.output<T>[]) : [v as z.output<T>],
    );
}

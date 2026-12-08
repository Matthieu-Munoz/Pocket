// Month close (docs/spec/02-concepts.md#month-close,
// docs/design/screens/month-close.md). Implemented in Phase 5 (engine-close).
import type { Cents } from "../domain/primitives";
import { notImplemented } from "./stub";
import type {
  ClosePreview,
  DueResolution,
  MonthInput,
  MonthSnapshot,
} from "./types";

/**
 * Per-line planned vs actual, rollover carries and the leftover, with each
 * due item counted as resolved (one left unresolved counts as skipped).
 */
export function closePreview(
  input: MonthInput,
  resolutions: DueResolution[],
): ClosePreview {
  return notImplemented("close.closePreview", input, resolutions);
}

/** The snapshot stored at close: the preview without its step-1 fields. */
export function closeSnapshot(preview: ClosePreview): MonthSnapshot {
  return notImplemented("close.closeSnapshot", preview);
}

/** The net change to a closed month's left to spend since its close (_Modifié après clôture : −12 €_). */
export function lateChange(
  snapshot: MonthSnapshot,
  recomputed: MonthSnapshot,
): Cents {
  return notImplemented("close.lateChange", snapshot, recomputed);
}

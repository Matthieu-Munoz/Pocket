// The system prompt's answer as the lock reads it (lock-model.ts): a phone
// without any screen lock (none set, nothing enrolled, no hardware) is let
// in, since the lock gates the screens and never the key; a cancel, a
// lockout or a failure keeps it locked (_Déverrouiller_ asks again).
import type { LocalAuthenticationResult } from "expo-local-authentication";

const NO_SCREEN_LOCK = new Set([
  "not_enrolled",
  "passcode_not_set",
  "not_available",
]);

export function promptAnswer(
  result: Pick<LocalAuthenticationResult, "success"> & { error?: string },
): "success" | "cancel" | "unavailable" {
  if (result.success) return "success";
  return result.error && NO_SCREEN_LOCK.has(result.error)
    ? "unavailable"
    : "cancel";
}

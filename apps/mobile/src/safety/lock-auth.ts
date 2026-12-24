// The system prompt's answer as the lock reads it (lock-model.ts): only a
// success opens; a cancel, a lockout, a sensor that doesn't answer or any
// failure keeps it locked (_Déverrouiller_ asks again). That the phone has no
// screen lock any more is asked before the prompt (lock-device.ts), never
// read from its errors.
import type { LocalAuthenticationResult } from "expo-local-authentication";

export function promptAnswer(
  result: Pick<LocalAuthenticationResult, "success"> & { error?: string },
): "success" | "cancel" {
  return result.success ? "success" : "cancel";
}

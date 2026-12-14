// The self-test's logcat line (`adb logcat | grep POCKET_SELFTEST`): ok, or
// the first mismatch's name, never a key or a plaintext.
import type { SelfTestResult } from "@pocket/shared/crypto/selftest";

export function selfTestLine(result: SelfTestResult): string {
  if (result.ok) return "POCKET_SELFTEST ok";
  const detail = result.error
    ? `${result.passed} passed, ${result.error}`
    : `${result.passed} passed`;
  return `POCKET_SELFTEST fail ${result.first} (${detail})`;
}

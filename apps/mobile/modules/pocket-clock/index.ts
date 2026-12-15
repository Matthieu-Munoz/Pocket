// The phone's since-boot clock (the local `PocketClock` module,
// android/…/PocketClockModule.kt): it counts through deep sleep and through
// the app's death, and the date settings don't move it. What the corrected
// clock is anchored to (the store's `anchorClock`), what the age of a relay
// `Date` and the lock's time away are measured on. Absent on the web and in
// unit tests: `performance.now` then, and no boot to anchor to.
import type { BootClock } from "@pocket/shared";
import { requireOptionalNativeModule } from "expo";

type Native = { elapsedRealtime(): number; bootCount(): number };

const native = requireOptionalNativeModule<Native>("PocketClock");
/** Which start this is; the same for as long as the app runs. */
let boot: number | null = null;

/** Milliseconds on a clock that only counts; never throws. */
export function elapsedNow(): number {
  return native ? native.elapsedRealtime() : performance.now();
}

/** That clock and the boot it counts from; null when the phone doesn't say. */
export function bootClock(): BootClock | null {
  if (!native) return null;
  if (boot === null) {
    const count = native.bootCount();
    if (count < 0) return null;
    boot = count;
  }
  return { elapsedMs: native.elapsedRealtime(), boot };
}

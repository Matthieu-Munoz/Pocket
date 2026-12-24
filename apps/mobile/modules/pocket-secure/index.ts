// `FLAG_SECURE` on Pocket's window (the local `PocketSecure` module,
// android/…/PocketSecureModule.kt): set while the app lock holds the app or
// the 12 words show, so the recents thumbnail and screenshots show nothing
// of them. Only src/safety/secure-device.ts calls it: it knows both.
// Absent on the web and in unit tests: then it does nothing.
import { requireOptionalNativeModule } from "expo";

type Native = { setSecure(on: boolean): Promise<void> };

const native = requireOptionalNativeModule<Native>("PocketSecure");

/** Sets or clears `FLAG_SECURE`; never throws. */
export async function setSecureWindow(on: boolean): Promise<void> {
  try {
    await native?.setSecure(on);
  } catch {}
}

// What Pocket asks of its window (the local `PocketSecure` module,
// android/…/PocketSecureModule.kt): `FLAG_SECURE` while the app lock holds
// the app or the 12 words show or are typed, so the recents thumbnail and
// screenshots show nothing of them (only src/safety/secure-device.ts calls
// it: it knows both); and no other app over it while a device is being added.
// Absent on the web and in unit tests: then it does nothing.
import { requireOptionalNativeModule } from "expo";

type Native = {
  setSecure(on: boolean): Promise<void>;
  setCoversRefused(on: boolean): Promise<void>;
};

const native = requireOptionalNativeModule<Native>("PocketSecure");

/** Sets or clears `FLAG_SECURE`; never throws. */
export async function setSecureWindow(on: boolean): Promise<void> {
  try {
    await native?.setSecure(on);
  } catch {}
}

/**
 * Other apps' windows hidden while Pocket shows (Android 12 and later), or
 * touches that come through one refused (before); never throws.
 */
export async function setCoversRefused(on: boolean): Promise<void> {
  try {
    await native?.setCoversRefused(on);
  } catch {}
}

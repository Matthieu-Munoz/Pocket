package expo.modules.pocketclock

import android.os.SystemClock
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The phone's since-boot clock (Phase 7, Task K1): `elapsedRealtime` counts
 * through deep sleep and through the app's death, and no setting moves it.
 * `BOOT_COUNT` says which start it counts from. React Native's
 * `performance.now` stops in deep sleep and starts over with nothing to tell
 * which boot it was. No permission here; both are read on the JS thread.
 */
class PocketClockModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PocketClock")

    Function("elapsedRealtime") {
      SystemClock.elapsedRealtime().toDouble()
    }

    // -1 when the phone doesn't say: no anchor then (index.ts).
    Function("bootCount") {
      val resolver = appContext.reactContext?.contentResolver ?: return@Function -1
      Settings.Global.getInt(resolver, Settings.Global.BOOT_COUNT, -1)
    }
  }
}

package expo.modules.pocketsecure

import android.view.WindowManager
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * `FLAG_SECURE` on Pocket's window while the app lock holds it (app-lock.md
 * § States: the recents thumbnail shows nothing of the budget, and no
 * screenshot is taken). A local module rather than expo-screen-capture,
 * whose manifest adds READ_MEDIA_IMAGES and READ_EXTERNAL_STORAGE for its
 * screenshot listener, which Pocket doesn't use. No permission here.
 */
class PocketSecureModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PocketSecure")

    AsyncFunction("setSecure") { on: Boolean ->
      val window = appContext.currentActivity?.window ?: return@AsyncFunction
      if (on) {
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
      } else {
        window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
      }
    }.runOnQueue(Queues.MAIN)
  }
}

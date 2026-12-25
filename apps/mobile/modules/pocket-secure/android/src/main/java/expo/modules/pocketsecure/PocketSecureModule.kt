package expo.modules.pocketsecure

import android.os.Build
import android.view.WindowManager
import android.view.inspector.WindowInspector
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * `FLAG_SECURE` on Pocket's window while the app lock holds it (app-lock.md
 * § States: the recents thumbnail shows nothing of the budget, and no
 * screenshot is taken). A local module rather than expo-screen-capture,
 * whose manifest adds READ_MEDIA_IMAGES and READ_EXTERNAL_STORAGE for its
 * screenshot listener, which Pocket doesn't use.
 *
 * `setCoversRefused`, while a device is being added (pairing.md): Android 12
 * and later hides the other apps' windows over Pocket
 * (HIDE_OVERLAY_WINDOWS, a normal permission, in app.config.ts). Android 10
 * and 11 have no such call: each of Pocket's windows, the dialog's included,
 * then drops the touches that come through another app's.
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

    AsyncFunction("setCoversRefused") { on: Boolean ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        appContext.currentActivity?.window?.setHideOverlayWindows(on)
      } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        WindowInspector.getGlobalWindowViews().forEach {
          it.filterTouchesWhenObscured = on
        }
      }
    }.runOnQueue(Queues.MAIN)
  }
}

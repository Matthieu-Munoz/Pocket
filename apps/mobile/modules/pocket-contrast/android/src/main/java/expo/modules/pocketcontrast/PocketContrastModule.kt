package expo.modules.pocketcontrast

import android.app.UiModeManager
import android.content.Context
import android.os.Build
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val CONTRAST_CHANGE = "onContrastChange"

/**
 * Android's system contrast level (Settings > Accessibility > Color contrast,
 * Android 14+): 0 standard, 0.5 medium, 1 high. React Native does not expose
 * `UiModeManager.getContrast()`, so Pocket reads it here (02-color, 11-platforms
 * § Theming native components). Before Android 14 the level is always 0.
 */
class PocketContrastModule : Module() {
  private val uiModeManager: UiModeManager?
    get() = appContext.reactContext?.getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager

  private var listener: UiModeManager.ContrastChangeListener? = null

  override fun definition() = ModuleDefinition {
    Name("PocketContrast")

    Events(CONTRAST_CHANGE)

    Function("getContrast") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        uiModeManager?.contrast ?: 0f
      } else {
        0f
      }
    }

    OnStartObserving {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        val context = appContext.reactContext
        val manager = uiModeManager
        if (context != null && manager != null && listener == null) {
          val onChange = UiModeManager.ContrastChangeListener { contrast ->
            sendEvent(CONTRAST_CHANGE, mapOf("contrast" to contrast))
          }
          manager.addContrastChangeListener(ContextCompat.getMainExecutor(context), onChange)
          listener = onChange
        }
      }
    }

    OnStopObserving {
      removeListener()
    }

    // A JS reload destroys the module without calling OnStopObserving: drop
    // the listener here too, or each reload leaves one behind holding a dead
    // ReactContext.
    OnDestroy {
      removeListener()
    }
  }

  private fun removeListener() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      listener?.let { uiModeManager?.removeContrastChangeListener(it) }
    }
    listener = null
  }
}

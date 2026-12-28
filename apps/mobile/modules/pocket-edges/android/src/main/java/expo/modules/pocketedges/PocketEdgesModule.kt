package expo.modules.pocketedges

import android.content.Context
import android.graphics.Rect
import android.os.Build
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ExpoView

/**
 * A view whose room is its own right up to the screen's edges: a finger that
 * starts there draws, it doesn't go back. React Native doesn't expose
 * `setSystemGestureExclusionRects`. Android keeps 200 dp of each edge at
 * most for an app, and has no back gesture before Android 10.
 */
class PocketEdgesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PocketEdges")

    View(EdgesView::class) {}
  }
}

class EdgesView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  // An ExpoView is a LinearLayout, which would put its children in a row:
  // React Native measures and places them, as in its own views.
  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    setMeasuredDimension(
      MeasureSpec.getSize(widthMeasureSpec),
      MeasureSpec.getSize(heightMeasureSpec),
    )
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      systemGestureExclusionRects = listOf(Rect(0, 0, width, height))
    }
  }
}

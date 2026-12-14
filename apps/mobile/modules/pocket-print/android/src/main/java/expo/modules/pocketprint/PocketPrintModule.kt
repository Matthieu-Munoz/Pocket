package expo.modules.pocketprint

import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * An HTML page in Android's print dialog on the paper the page asks for
 * (the recovery kit, recovery-phrase.md § The recovery kit: A4). expo-print
 * hands the dialog no paper, so it starts on the phone's default (Letter on
 * an en-US phone). Here the job asks for ISO A4, and the dialog prints it
 * or saves it as a PDF named after the job.
 *
 * The page is laid out in a WebView that never navigates and runs no
 * script, nothing is written to a file (the kit holds the 12 words), and
 * the WebView is held only until the dialog has its adapter (Android's
 * "Printing HTML documents"). Resolves once the dialog is open; rejects
 * `ERR_NO_ACTIVITY`, `ERR_NO_PRINT` or `ERR_PRINT`.
 */
class PocketPrintModule : Module() {
  /** The page being laid out, until the dialog has it. */
  private var pending: WebView? = null

  override fun definition() = ModuleDefinition {
    Name("PocketPrint")

    AsyncFunction("printPage") { html: String, jobName: String, paper: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_NO_ACTIVITY", "No activity to print from", null)
        return@AsyncFunction
      }
      val manager = activity.getSystemService(Context.PRINT_SERVICE) as? PrintManager
      if (manager == null) {
        promise.reject("ERR_NO_PRINT", "No print service", null)
        return@AsyncFunction
      }
      val media = when (paper) {
        "A4" -> PrintAttributes.MediaSize.ISO_A4
        else -> {
          promise.reject("ERR_PRINT", "Unknown paper $paper", null)
          return@AsyncFunction
        }
      }
      val view = WebView(activity)
      view.settings.javaScriptEnabled = false
      view.webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

        override fun onPageFinished(view: WebView, url: String?) {
          if (pending !== view) return
          pending = null
          try {
            val attributes = PrintAttributes.Builder()
              .setMediaSize(media)
              .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
              .build()
            manager.print(jobName, view.createPrintDocumentAdapter(jobName), attributes)
            promise.resolve(null)
          } catch (e: Exception) {
            promise.reject("ERR_PRINT", e.message ?: "Print failed", e)
          }
        }
      }
      pending = view
      view.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
    }.runOnQueue(Queues.MAIN)
  }
}

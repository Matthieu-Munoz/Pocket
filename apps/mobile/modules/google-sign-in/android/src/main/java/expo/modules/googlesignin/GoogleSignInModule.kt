package expo.modules.googlesignin

import android.os.CancellationSignal
import androidx.core.content.ContextCompat
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Google sign-in through Android's Credential Manager (local-first plan,
 * Task MA1; the accounts plan's Task M1). `signIn` shows Google's own account
 * sheet ("Sign in with Google") and answers Google's ID token, whose audience
 * is the web client id the server checks. There is no code exchange and no
 * client secret: the app posts the token to `auth/google/token`.
 *
 * Results: `{ idToken }`, or `{ cancelled: true }` when the person closes the
 * sheet. Anything else rejects: `ERR_NO_CREDENTIAL` (no Google account on the
 * phone, or none allowed), `ERR_NO_ACTIVITY`, `ERR_GOOGLE_SIGN_IN` with the
 * platform's message. A token never reaches a log.
 */
class GoogleSignInModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PocketGoogleSignIn")

    AsyncFunction("signIn") { webClientId: String, nonce: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_NO_ACTIVITY", "No activity to show Google's sheet over", null)
        return@AsyncFunction
      }
      val option = GetSignInWithGoogleOption.Builder(webClientId)
        .setNonce(nonce)
        .build()
      val request = GetCredentialRequest.Builder()
        .addCredentialOption(option)
        .build()
      CredentialManager.create(activity).getCredentialAsync(
        activity,
        request,
        CancellationSignal(),
        ContextCompat.getMainExecutor(activity),
        object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
          override fun onResult(result: GetCredentialResponse) {
            val credential = result.credential
            if (credential is CustomCredential &&
              credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
            ) {
              try {
                val google = GoogleIdTokenCredential.createFrom(credential.data)
                promise.resolve(mapOf("idToken" to google.idToken))
              } catch (e: GoogleIdTokenParsingException) {
                promise.reject("ERR_GOOGLE_SIGN_IN", "Unreadable Google credential", null)
              }
            } else {
              promise.reject("ERR_GOOGLE_SIGN_IN", "Unexpected credential type", null)
            }
          }

          override fun onError(e: GetCredentialException) {
            when (e) {
              is GetCredentialCancellationException ->
                promise.resolve(mapOf("cancelled" to true))
              is NoCredentialException ->
                promise.reject("ERR_NO_CREDENTIAL", e.message ?: "No credential", null)
              else ->
                promise.reject("ERR_GOOGLE_SIGN_IN", e.message ?: e.type, null)
            }
          }
        },
      )
    }

    // After signing out: Credential Manager forgets the account it picked, so
    // the next sign-in shows the sheet again instead of auto-selecting it.
    AsyncFunction("clearCredentialState") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve(null)
        return@AsyncFunction
      }
      CredentialManager.create(context).clearCredentialStateAsync(
        ClearCredentialStateRequest(),
        CancellationSignal(),
        ContextCompat.getMainExecutor(context),
        object : CredentialManagerCallback<Void?, ClearCredentialException> {
          override fun onResult(result: Void?) {
            promise.resolve(null)
          }

          override fun onError(e: ClearCredentialException) {
            // Nothing to clear is not a failure worth showing.
            promise.resolve(null)
          }
        },
      )
    }
  }
}

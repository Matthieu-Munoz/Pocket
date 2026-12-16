package expo.modules.pocketpackage

import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.MessageDigest

/**
 * What a downloaded APK says it is, before the in-app update hands it to
 * Android's installer (src/update/updater.ts): its package name, version
 * code, and whether it is signed with the same certificates as the running
 * app. Android refuses another key only for the same package name, so the
 * updater checks all three itself. Read with PackageManager, nothing
 * installed; no permission needed.
 */
class PocketPackageModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PocketPackage")

    AsyncFunction("inspectArchive") { uri: String ->
      val context = appContext.reactContext ?: return@AsyncFunction null
      val path = Uri.parse(uri).path ?: return@AsyncFunction null
      val pm = context.packageManager
      val archive = archiveInfo(pm, path) ?: return@AsyncFunction null
      val own = ownInfo(pm, context.packageName)
      val theirs = signers(archive)
      mapOf(
        "packageName" to archive.packageName,
        "versionCode" to versionCodeOf(archive).toDouble(),
        "sameSigner" to (theirs.isNotEmpty() && theirs == signers(own)),
      )
    }
  }

  private val flags: Int
    get() =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        PackageManager.GET_SIGNING_CERTIFICATES
      } else {
        @Suppress("DEPRECATION")
        PackageManager.GET_SIGNATURES
      }

  @Suppress("DEPRECATION")
  private fun archiveInfo(pm: PackageManager, path: String): PackageInfo? =
    pm.getPackageArchiveInfo(path, flags)

  @Suppress("DEPRECATION")
  private fun ownInfo(pm: PackageManager, name: String): PackageInfo =
    pm.getPackageInfo(name, flags)

  /** The SHA-256 of each certificate signing the APK's contents, hex; empty when none could be read. */
  private fun signers(info: PackageInfo): Set<String> {
    val certs =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        info.signingInfo?.apkContentsSigners
      } else {
        @Suppress("DEPRECATION")
        info.signatures
      }
    return certs.orEmpty().map { sha256(it.toByteArray()) }.toSet()
  }

  private fun versionCodeOf(info: PackageInfo): Long =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      info.longVersionCode
    } else {
      @Suppress("DEPRECATION")
      info.versionCode.toLong()
    }

  private fun sha256(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
}

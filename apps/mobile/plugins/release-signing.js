// Signs the release APK with Pocket's own key (Phase 6, K3; plan, Open
// questions 3). Without it, `assembleRelease` signs with the React Native
// template's debug key, which is public: anyone could build an APK Android
// would accept as an update. The in-app update makes the key matter.
//
// The keystore lives outside the repo. `deploy/publish-apk.sh` passes it
// through the environment at build time:
//   POCKET_KEYSTORE           absolute path to the .jks
//   POCKET_KEYSTORE_PASSWORD  store password
//   POCKET_KEY_ALIAS          key alias (default: pocket)
//   POCKET_KEY_PASSWORD       key password (default: the store password)
// With POCKET_KEYSTORE unset (dev builds, `expo run:android`), the release
// build keeps the template's debug signing.
const { withAppBuildGradle } = require("expo/config-plugins");

const MARKER = "// pocket-release-signing";

const SIGNING_CONFIG = `
        release {
            ${MARKER}
            if (System.getenv("POCKET_KEYSTORE")) {
                storeFile file(System.getenv("POCKET_KEYSTORE"))
                storePassword System.getenv("POCKET_KEYSTORE_PASSWORD")
                keyAlias System.getenv("POCKET_KEY_ALIAS") ?: "pocket"
                keyPassword System.getenv("POCKET_KEY_PASSWORD") ?: System.getenv("POCKET_KEYSTORE_PASSWORD")
            }
        }`;

/**
 * Adds a `release` signing config beside the template's `debug` one, and
 * points the release build type at it when POCKET_KEYSTORE is set.
 */
function addReleaseSigning(gradle) {
  if (gradle.includes(MARKER)) return gradle;
  const signingConfigs = /signingConfigs\s*\{/;
  if (!signingConfigs.test(gradle)) {
    throw new Error("release-signing: no signingConfigs block in build.gradle");
  }
  let out = gradle.replace(signingConfigs, (m) => m + SIGNING_CONFIG);
  // The template's release build type: `signingConfig signingConfigs.debug`.
  const releaseType =
    /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/;
  if (!releaseType.test(out)) {
    throw new Error("release-signing: no release build type signed with debug");
  }
  out = out.replace(
    releaseType,
    '$1signingConfig System.getenv("POCKET_KEYSTORE") ? signingConfigs.release : signingConfigs.debug',
  );
  return out;
}

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = addReleaseSigning(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = Object.assign(withReleaseSigning, { addReleaseSigning });

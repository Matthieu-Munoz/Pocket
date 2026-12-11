import { describe, expect, it } from "vitest";
import plugin from "./release-signing.js";

const { addReleaseSigning } = plugin;

/** SDK 58's android/app/build.gradle as prebuild writes it (the parts the plugin edits). */
const TEMPLATE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`;

describe("release-signing", () => {
  it("adds a release signing config read from the environment", () => {
    const out = addReleaseSigning(TEMPLATE);
    expect(out).toContain('storeFile file(System.getenv("POCKET_KEYSTORE"))');
    expect(out).toContain(
      'storePassword System.getenv("POCKET_KEYSTORE_PASSWORD")',
    );
  });

  it("signs release with it only when POCKET_KEYSTORE is set; debug stays on debug", () => {
    const out = addReleaseSigning(TEMPLATE);
    const buildTypes = out.slice(out.indexOf("buildTypes"));
    expect(buildTypes).toContain(
      'signingConfig System.getenv("POCKET_KEYSTORE") ? signingConfigs.release : signingConfigs.debug',
    );
    const debugType = buildTypes.slice(0, buildTypes.indexOf("release {"));
    expect(debugType).toContain("signingConfig signingConfigs.debug");
  });

  it("is idempotent", () => {
    const once = addReleaseSigning(TEMPLATE);
    expect(addReleaseSigning(once)).toBe(once);
  });

  it("fails loudly when the template changes shape", () => {
    expect(() => addReleaseSigning("android {}")).toThrow(/signingConfigs/);
  });
});

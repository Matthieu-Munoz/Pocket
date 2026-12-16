// What a downloaded APK says it is (the local `PocketPackage` module,
// android/…/PocketPackageModule.kt): package name, version code, and whether
// its signer is the running app's. The in-app update reads it before the
// installer (src/update/updater.ts). Absent on the web and in unit tests:
// then null, and nothing installs.
import { requireOptionalNativeModule } from "expo";

export type ArchiveInfo = {
  packageName: string;
  versionCode: number;
  sameSigner: boolean;
};

type Native = { inspectArchive(uri: string): Promise<ArchiveInfo | null> };

const native = requireOptionalNativeModule<Native>("PocketPackage");

/** The APK at `uri` (a `file://` URI), or null when it can't be read. */
export async function inspectArchive(uri: string): Promise<ArchiveInfo | null> {
  return (await native?.inspectArchive(uri)) ?? null;
}

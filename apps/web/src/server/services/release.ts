// GET app/release (Phase 6 plan, Decisions: The in-app update): the record of
// the APK published at /pocket.apk, which `deploy/publish-apk.sh` writes beside
// the file (`pocket.apk.json`) after uploading it. It reveals nothing the
// public APK doesn't. No record, or one that doesn't parse: no release (404),
// with a log line for the second; never a 500.
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { type AppRelease, appReleaseSchema } from "@pocket/shared";
import { APK_FILE } from "@/server/apk";

/** `pocket.apk.json` in the APK's folder (POCKET_APK_FILE, read per call). */
export function releaseFile(): string {
  const apk = process.env.POCKET_APK_FILE || APK_FILE;
  return path.join(path.dirname(apk), "pocket.apk.json");
}

type Log = (message: string) => void;

/** The published release, or null when there is none (or it is unreadable). */
export async function readRelease(
  file: string = releaseFile(),
  log: Log = (message) => console.warn(message),
): Promise<AppRelease | null> {
  let content: string;
  try {
    // A runtime file outside the build (see apk.ts).
    content = await readFile(/*turbopackIgnore: true*/ file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      log(`app release: cannot read ${file}: ${String(error)}`);
    }
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    log(`app release: ${file} is not JSON`);
    return null;
  }
  const release = appReleaseSchema.safeParse(parsed);
  if (!release.success) {
    const issue = release.error.issues[0];
    log(
      `app release: ${file} doesn't match the contract (${issue?.path.join(".") ?? ""}: ${issue?.message ?? ""})`,
    );
    return null;
  }
  return release.data;
}

// GET /api/build-hash.txt (Phase 7, S2; local-first design §10): the SHA-256
// list of the static files of the running build, which deploy.sh writes
// beside the APK after each deploy (deploy/build-hash.sh). Public, as
// /api/health's version it names.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { serviceRoute } from "@/server/api";

const TEXT = "text/plain; charset=utf-8";

/** `build-hash.txt` in the APK's folder (POCKET_APK_FILE, read per call). */
function buildHashFile(): string {
  const apk = process.env.POCKET_APK_FILE || "/downloads/pocket.apk";
  return path.join(path.dirname(apk), "build-hash.txt");
}

export const GET = serviceRoute(
  async () => {
    let list: string;
    try {
      // A runtime file outside the build (see server/apk.ts).
      list = await readFile(/*turbopackIgnore: true*/ buildHashFile(), "utf8");
    } catch {
      return new Response("Pas encore de liste publiée.", {
        status: 404,
        headers: { "Content-Type": TEXT, "Cache-Control": "no-store" },
      });
    }
    return new Response(list, {
      headers: { "Content-Type": TEXT, "Cache-Control": "no-store" },
    });
  },
  { legacyReadOnly: "public" },
);

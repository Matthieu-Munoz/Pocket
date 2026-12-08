import "server-only";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

/**
 * Where the Android APK lives on the server. It is not in the image: it sits in
 * /opt/pocket/downloads on the VPS, mounted read-only into the web container,
 * so a new build ships with deploy/publish-apk.sh and no web redeploy.
 */
export const APK_FILE = process.env.POCKET_APK_FILE ?? "/downloads/pocket.apk";

// The path is a runtime file outside the build: the turbopackIgnore comments
// keep Next from tracing the whole project into the standalone output.
export async function apkResponse(file: string = APK_FILE): Promise<Response> {
  let size: number;
  try {
    const info = await stat(/*turbopackIgnore: true*/ file);
    if (!info.isFile()) throw new Error("not a file");
    size = info.size;
  } catch {
    return new Response("Pas encore d’APK publié.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const body = Readable.toWeb(
    createReadStream(/*turbopackIgnore: true*/ file),
  ) as ReadableStream;
  return new Response(body, {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Length": String(size),
      "Content-Disposition": 'attachment; filename="pocket.apk"',
      // The file is replaced in place by each publish: never serve a stale one.
      "Cache-Control": "no-store",
    },
  });
}

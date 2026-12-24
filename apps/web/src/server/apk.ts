import "server-only";
import { type FileHandle, open, stat } from "node:fs/promises";

/**
 * Where the Android APK lives on the server. It is not in the image: it sits in
 * /opt/pocket/downloads on the VPS, mounted read-only into the web container,
 * so a new build ships with deploy/publish-apk.sh and no web redeploy.
 */
export const APK_FILE = process.env.POCKET_APK_FILE ?? "/downloads/pocket.apk";

const CHUNK_BYTES = 64 * 1024;

/**
 * The file's bytes. It is opened at the first read, not before: an answer
 * whose body nobody reads (the client already gone) holds no open file. It
 * is closed at the end, on an error, and when the reader cancels.
 *
 * `size` is what the answer's Content-Length said: a file replaced between
 * the two fails the download instead of sending another length.
 */
function lazyFile(file: string, size: number): ReadableStream<Uint8Array> {
  let handle: FileHandle | null = null;
  const close = async () => {
    const opened = handle;
    handle = null;
    await opened?.close();
  };
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        try {
          if (handle === null) {
            handle = await open(/*turbopackIgnore: true*/ file);
            if ((await handle.stat()).size !== size) {
              throw new Error("the APK was replaced");
            }
          }
          const { bytesRead, buffer } = await handle.read(
            new Uint8Array(CHUNK_BYTES),
            0,
            CHUNK_BYTES,
            null,
          );
          if (bytesRead > 0) {
            controller.enqueue(buffer.subarray(0, bytesRead));
          } else {
            await close();
            controller.close();
          }
        } catch (error) {
          await close();
          throw error;
        }
      },
      cancel: close,
    },
    // Nothing is read ahead of the reader.
    { highWaterMark: 0 },
  );
}

// The path is a runtime file outside the build: the turbopackIgnore comments
// keep Next from tracing the whole project into the standalone output.
/** `GET /pocket.apk`, and its `HEAD`: the same headers, no body. */
export async function apkResponse(
  file: string = APK_FILE,
  method: "GET" | "HEAD" = "GET",
): Promise<Response> {
  let size: number;
  try {
    const info = await stat(/*turbopackIgnore: true*/ file);
    if (!info.isFile()) throw new Error("not a file");
    size = info.size;
  } catch {
    return new Response(method === "HEAD" ? null : "Pas encore d’APK publié.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new Response(method === "HEAD" ? null : lazyFile(file, size), {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Length": String(size),
      "Content-Disposition": 'attachment; filename="pocket.apk"',
      // The file is replaced in place by each publish: never serve a stale one.
      "Cache-Control": "no-store",
    },
  });
}

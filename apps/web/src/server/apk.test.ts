import {
  type FileHandle,
  mkdtemp,
  open,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { apkResponse } from "./apk";

vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  return { ...real, open: vi.fn(real.open) };
});
const openMock = vi.mocked(open);

let dir: string;
let file: string;
const bytes = Buffer.from("PK\u0003\u0004 fake apk bytes");

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "pocket-apk-"));
  file = path.join(dir, "pocket.apk");
  await writeFile(file, bytes);
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("apkResponse", () => {
  it("serves the APK as an Android package download", async () => {
    const res = await apkResponse(file);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe(
      "application/vnd.android.package-archive",
    );
    expect(res.headers.get("Content-Length")).toBe(String(bytes.length));
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="pocket.apk"',
    );
    // A new build replaces the file in place: Cloudflare must not keep an old one.
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(bytes);
  });

  it("opens the file at the first read only, and closes it at the end or on a cancel", async () => {
    const opened = async (run: () => Promise<unknown>) => {
      openMock.mockClear();
      await run();
      const handles = await Promise.all(
        openMock.mock.results.map((r) => r.value as Promise<FileHandle>),
      );
      // A closed handle's descriptor is -1.
      return handles.map((h) => h.fd);
    };
    // Nobody reads the body.
    expect(await opened(() => apkResponse(file))).toEqual([]);
    expect(
      await opened(async () => (await apkResponse(file)).body?.cancel()),
    ).toEqual([]);
    // Read to the end.
    expect(
      await opened(async () => (await apkResponse(file)).arrayBuffer()),
    ).toEqual([-1]);
    // Stopped after a first chunk.
    expect(
      await opened(async () => {
        const reader = (await apkResponse(file)).body?.getReader();
        await reader?.read();
        await reader?.cancel();
      }),
    ).toEqual([-1]);
  });

  it("sends a file of several chunks whole", async () => {
    const large = path.join(dir, "large.apk");
    const content = Buffer.alloc(200_001, "pocket");
    await writeFile(large, content);
    const res = await apkResponse(large);
    expect(Buffer.from(await res.arrayBuffer()).equals(content)).toBe(true);
  });

  it("fails the download of a file replaced by another length meanwhile", async () => {
    const replaced = path.join(dir, "replaced.apk");
    await writeFile(replaced, bytes);
    const res = await apkResponse(replaced);
    await writeFile(replaced, Buffer.concat([bytes, bytes]));
    await expect(res.arrayBuffer()).rejects.toThrow();
  });

  it("answers HEAD with GET's headers, no body, the file never opened", async () => {
    openMock.mockClear();
    const head = await apkResponse(file, "HEAD");
    expect(head.status).toBe(200);
    expect(head.body).toBeNull();
    expect([...head.headers]).toEqual([...(await apkResponse(file)).headers]);
    expect(openMock).not.toHaveBeenCalled();
    const missing = await apkResponse(path.join(dir, "missing.apk"), "HEAD");
    expect(missing.status).toBe(404);
    expect(missing.body).toBeNull();
  });

  it("is a 404 when no APK has been published", async () => {
    const res = await apkResponse(path.join(dir, "missing.apk"));
    expect(res.status).toBe(404);
  });
});

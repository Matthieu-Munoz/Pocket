import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { apkResponse } from "./apk";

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

  it("is a 404 when no APK has been published", async () => {
    const res = await apkResponse(path.join(dir, "missing.apk"));
    expect(res.status).toBe(404);
  });
});

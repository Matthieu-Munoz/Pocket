// GET /api/app/release (Phase 6 plan, Task X3): the record
// `deploy/publish-apk.sh` writes beside the APK (`pocket.apk.json`). A missing
// or malformed record is a 404, never a 500. And the script itself, run with
// a fake APK, a fake Android SDK and a fake ssh that "uploads" into a local
// folder: nothing leaves the machine.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { type AppRelease, apiRoutes } from "@pocket/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { readRelease, releaseFile } from "./release";

const RECORD: AppRelease = {
  versionCode: 412,
  versionName: "0.1.0",
  commit: "3f8ad52c0ffee0000000000000000000000000ab",
  sha256: "a".repeat(64),
  size: 48_213_504,
  publishedAt: "2026-12-11T14:02:00Z",
};

let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "pocket-release-"));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
});

async function folderWith(name: string, content?: string): Promise<string> {
  const folder = path.join(dir, name);
  await mkdir(folder, { recursive: true });
  if (content !== undefined) {
    await writeFile(path.join(folder, "pocket.apk.json"), content);
  }
  return folder;
}

describe("releaseFile", () => {
  it("is pocket.apk.json beside POCKET_APK_FILE", () => {
    vi.stubEnv("POCKET_APK_FILE", "/srv/files/pocket.apk");
    expect(releaseFile()).toBe("/srv/files/pocket.apk.json");
  });

  it("defaults to the container's /downloads folder", () => {
    vi.stubEnv("POCKET_APK_FILE", undefined);
    expect(releaseFile()).toBe("/downloads/pocket.apk.json");
  });
});

describe("readRelease", () => {
  it("answers the record", async () => {
    const folder = await folderWith("ok", JSON.stringify(RECORD));
    const log = vi.fn();
    expect(
      await readRelease(path.join(folder, "pocket.apk.json"), log),
    ).toEqual(RECORD);
    expect(log).not.toHaveBeenCalled();
  });

  it("is null, quietly, when nothing is published", async () => {
    const folder = await folderWith("none");
    const log = vi.fn();
    expect(await readRelease(path.join(folder, "pocket.apk.json"), log)).toBe(
      null,
    );
    expect(log).not.toHaveBeenCalled();
  });

  it.each([
    ["not JSON", "{ versionCode: 412"],
    ["a wrong shape", JSON.stringify({ ...RECORD, sha256: "nope" })],
    ["a missing field", JSON.stringify({ ...RECORD, versionCode: undefined })],
    ["an empty file", ""],
  ])("is null with a log line for %s", async (name, content) => {
    const folder = await folderWith(name.replaceAll(" ", "-"), content);
    const log = vi.fn();
    expect(await readRelease(path.join(folder, "pocket.apk.json"), log)).toBe(
      null,
    );
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("is null with a log line when the record is a folder", async () => {
    const folder = await folderWith("is-a-folder");
    await mkdir(path.join(folder, "pocket.apk.json"));
    const log = vi.fn();
    expect(await readRelease(path.join(folder, "pocket.apk.json"), log)).toBe(
      null,
    );
    expect(log).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/app/release", () => {
  const call = async () => {
    const { GET } = await import("@/app/api/app/release/route");
    return GET(
      new Request(`http://localhost:3000${apiRoutes.appRelease.path}`),
    );
  };

  it("answers the record beside POCKET_APK_FILE, never cached", async () => {
    const folder = await folderWith("route-ok", JSON.stringify(RECORD));
    vi.stubEnv("POCKET_APK_FILE", path.join(folder, "pocket.apk"));
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(apiRoutes.appRelease.response.parse(await res.json())).toEqual(
      RECORD,
    );
  });

  it("is a 404 without a record", async () => {
    const folder = await folderWith("route-none");
    vi.stubEnv("POCKET_APK_FILE", path.join(folder, "pocket.apk"));
    const res = await call();
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("is a 404, not a 500, with a malformed record", async () => {
    const folder = await folderWith("route-bad", "{");
    vi.stubEnv("POCKET_APK_FILE", path.join(folder, "pocket.apk"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await call();
    expect(res.status).toBe(404);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

// ---- deploy/publish-apk.sh ----

const SCRIPT = fileURLToPath(
  new URL("../../../../../deploy/publish-apk.sh", import.meta.url),
);
/** The pinned release certificate (publish-apk.sh's CERT_SHA256). */
const CERT = "759dd0bbf7bd1172c3aceb7f33a819e33bfe0953b1b087138b74b8772d7c95c2";
const COMMIT = "3f8ad52c0ffee0000000000000000000000000ab";

async function script(file: string, body: string): Promise<void> {
  await writeFile(file, `#!/usr/bin/env bash\n${body}\n`);
  await chmod(file, 0o755);
}

type Run = { code: number; stderr: string };

/** A fake SDK, ssh, curl and a logging mv, and a run of the script with them. */
async function fakeWorld(
  name: string,
  opts: { cert?: string; publishedCode?: number } = {},
) {
  const root = await folderWith(name);
  const bin = path.join(root, "bin");
  const tools = path.join(root, "sdk", "build-tools", "99.0.0");
  await mkdir(bin, { recursive: true });
  await mkdir(tools, { recursive: true });
  const log = path.join(root, "calls.log");
  await writeFile(log, "");
  await script(
    path.join(tools, "apksigner"),
    `echo "Signer #1 certificate SHA-256 digest: ${opts.cert ?? CERT}"`,
  );
  await script(
    path.join(tools, "aapt2"),
    `echo "package: name='fr.pocket.test' versionCode='413' versionName='0.1.0' platformBuildVersionName='16'"`,
  );
  // ssh HOST COMMAND: runs the command here, the "server" a local folder.
  await script(
    path.join(bin, "ssh"),
    `echo "ssh $1" >> "${log}"; shift; exec bash -c "$*"`,
  );
  await script(
    path.join(bin, "curl"),
    [
      `echo "curl $*" >> "${log}"`,
      // The version check (-o FILE -w '%{http_code}'): by default nothing is
      // published yet (404); with publishedCode, a record with that code.
      opts.publishedCode === undefined
        ? `if [[ " $* " == *" -w "* ]]; then printf 404;`
        : `if [[ " $* " == *" -w "* ]]; then while [[ "$1" != "-o" ]]; do shift; done; echo '{"versionCode":${opts.publishedCode}}' > "$2"; printf 200;`,
      `elif [[ " $* " == *" -fsSI "* ]]; then printf 'HTTP/2 200\\r\\ncontent-length: 1\\r\\n'; else echo '{}'; fi`,
    ].join("\n"),
  );
  await script(
    path.join(bin, "mv"),
    `echo "mv $(basename "$1") $(basename "$2")" >> "${log}"; exec /bin/mv "$@"`,
  );
  const apk = path.join(root, "app-release.apk");
  const bytes = Buffer.from(`PK\u0003\u0004 fake apk ${name}`);
  await writeFile(apk, bytes);
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH ?? ""}`,
    ANDROID_HOME: path.join(root, "sdk"),
    POCKET_SSH: "pocket-test-host",
    POCKET_DIR: path.join(root, "server"),
    POCKET_APK_COMMIT: COMMIT,
  };
  const run = async (): Promise<Run> => {
    try {
      const { stderr } = await promisify(execFile)("bash", [SCRIPT, apk], {
        env,
      });
      return { code: 0, stderr };
    } catch (error) {
      const e = error as { code: number; stderr: string };
      return { code: e.code, stderr: e.stderr };
    }
  };
  const downloads = path.join(root, "server", "downloads");
  const calls = async () => (await readFile(log, "utf8")).trim().split("\n");
  return { bytes, downloads, calls, run };
}

describe("deploy/publish-apk.sh", () => {
  it("refuses an APK whose version code is lower than the published one, and uploads nothing", async () => {
    const w = await fakeWorld("publish-lower", { publishedCode: 500 });
    const result = await w.run();
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("lower than the published 500");
    expect((await w.calls()).some((c) => c.startsWith("ssh"))).toBe(false);
  });

  it("publishes the same or a higher version code than the published one", async () => {
    const w = await fakeWorld("publish-higher", { publishedCode: 413 });
    expect((await w.run()).code).toBe(0);
  });

  it("uploads the APK, then writes its release record beside it", async () => {
    const w = await fakeWorld("publish-ok");
    expect(await w.run()).toEqual({ code: 0, stderr: "" });
    expect(await readFile(path.join(w.downloads, "pocket.apk"))).toEqual(
      w.bytes,
    );
    const record = await readRelease(
      path.join(w.downloads, "pocket.apk.json"),
      (message) => {
        throw new Error(message);
      },
    );
    expect(record).toMatchObject({
      versionCode: 413,
      versionName: "0.1.0",
      commit: COMMIT,
      sha256: createHash("sha256").update(w.bytes).digest("hex"),
      size: w.bytes.length,
    });
    const published = Date.parse(record?.publishedAt ?? "");
    expect(Math.abs(Date.now() - published)).toBeLessThan(60_000);
    // One SSH connection; the APK is in place before its record.
    const calls = await w.calls();
    expect(calls.filter((c) => c.startsWith("ssh"))).toEqual([
      "ssh pocket-test-host",
    ]);
    expect(calls.filter((c) => c.startsWith("mv"))).toEqual([
      "mv pocket.apk.new pocket.apk",
      "mv pocket.apk.json.new pocket.apk.json",
    ]);
  });

  it("uploads nothing, record included, for an APK not signed with the release key", async () => {
    const w = await fakeWorld("publish-wrong-key", { cert: "0".repeat(64) });
    expect((await w.run()).code).toBe(1);
    expect((await w.calls()).some((c) => c.startsWith("ssh"))).toBe(false);
  });
});

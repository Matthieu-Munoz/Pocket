// GET /api/app/release (Phase 6 plan, Task X3): the record
// `deploy/publish-apk.sh` writes beside the APK (`pocket.apk.json`). A missing
// or malformed record is a 404, never a 500. And the script itself, run with
// a fake APK, a fake Android SDK and a fake ssh that "uploads" into a local
// folder: nothing leaves the machine.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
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
const APP_JSON = fileURLToPath(
  new URL("../../../../mobile/app.json", import.meta.url),
);
/** The pinned release certificate (publish-apk.sh's CERT_SHA256). */
const CERT = "759dd0bbf7bd1172c3aceb7f33a819e33bfe0953b1b087138b74b8772d7c95c2";
const BUNDLE = "…https://pocket-app.fr…";
const sh = promisify(execFile);

async function script(file: string, body: string): Promise<void> {
  await writeFile(file, `#!/usr/bin/env bash\n${body}\n`);
  await chmod(file, 0o755);
}

type World = {
  cert?: string;
  publishedCode?: number;
  package?: string;
  versionCode?: number;
  debuggable?: boolean;
  bundle?: string;
  /** The commit production runs: the first of the two, or the last (default). */
  deployed?: "first" | "last";
  /** Production runs another commit from its second answer on. */
  deployedMeanwhile?: boolean;
  /** Bytes of the upload that reach the server. */
  arrives?: number;
};

/**
 * A repository of two commits holding the script, a fake SDK, ssh, curl, pnpm
 * and a logging mv, and a run of the script with them.
 */
async function fakeWorld(name: string, opts: World = {}) {
  const root = await folderWith(name);
  const repo = path.join(root, "repo");
  const bin = path.join(root, "bin");
  const tools = path.join(root, "sdk", "build-tools", "99.0.0");
  await mkdir(path.join(repo, "deploy"), { recursive: true });
  await mkdir(path.join(repo, "apps", "mobile"), { recursive: true });
  await mkdir(bin, { recursive: true });
  await mkdir(tools, { recursive: true });
  const git = async (...args: string[]) =>
    (
      await sh("git", [
        "-C",
        repo,
        "-c",
        "user.name=test",
        "-c",
        "user.email=test@example.org",
        "-c",
        "core.hooksPath=/dev/null",
        ...args,
      ])
    ).stdout.trim();
  await copyFile(SCRIPT, path.join(repo, "deploy", "publish-apk.sh"));
  await copyFile(APP_JSON, path.join(repo, "apps", "mobile", "app.json"));
  await writeFile(path.join(repo, ".gitignore"), ".env\n/downloads/\n");
  await git("init", "-q");
  await git("add", "-A");
  await git("commit", "-qm", "one");
  const first = await git("rev-parse", "HEAD");
  await git("commit", "-q", "--allow-empty", "-m", "two");
  const last = await git("rev-parse", "HEAD");

  const log = path.join(root, "calls.log");
  await writeFile(log, "");
  await script(
    path.join(tools, "apksigner"),
    `echo "Signer #1 certificate SHA-256 digest: ${opts.cert ?? CERT}"`,
  );
  await script(
    path.join(tools, "aapt2"),
    [
      `echo "package: name='${opts.package ?? "fr.matthieumnz.pocket"}' versionCode='${opts.versionCode ?? 2}' versionName='0.1.0' platformBuildVersionName='16'"`,
      opts.debuggable ? "echo application-debuggable" : "",
    ].join("\n"),
  );
  await script(
    path.join(bin, "unzip"),
    `printf '%s' '${opts.bundle ?? BUNDLE}'`,
  );
  // ssh HOST COMMAND: runs the command here, the "server" a local folder.
  await script(
    path.join(bin, "ssh"),
    `echo "ssh $1" >> "${log}"; shift; ${opts.arrives === undefined ? "" : `head -c ${opts.arrives} | `}bash -c "$*"`,
  );
  await script(
    path.join(bin, "curl"),
    [
      `echo "curl $*" >> "${log}"`,
      opts.deployedMeanwhile
        ? `if [[ "$*" == */api/health && $(grep -c api/health "${log}") -gt 1 ]]; then echo '{"version":"${first.slice(0, 8)}"}'; exit; fi`
        : "",
      `if [[ "$*" == */api/health ]]; then echo '{"version":"${(opts.deployed === "first" ? first : last).slice(0, 8)}"}'; exit; fi`,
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
  // pnpm install, then expo prebuild, which leaves a gradlew that "builds".
  await script(
    path.join(bin, "pnpm"),
    [
      `echo "pnpm $*" >> "${log}"`,
      `if [[ "$1" == exec ]]; then`,
      `  env > "${root}/build.env"; ls -A . ../.. > "${root}/build.files"`,
      `  mkdir -p android/app/build/outputs/apk/release`,
      `  printf '#!/usr/bin/env bash\\necho "gradlew $*" >> "${log}"\\nprintf built > app/build/outputs/apk/release/app-release.apk\\n' > android/gradlew`,
      `  chmod +x android/gradlew`,
      `fi`,
    ].join("\n"),
  );
  const apk = path.join(root, "app-release.apk");
  const bytes = Buffer.from(`PK\u0003\u0004 fake apk ${name}`);
  await writeFile(apk, bytes);
  await writeFile(path.join(root, "test.jks"), "keystore");
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH ?? ""}`,
    ANDROID_HOME: path.join(root, "sdk"),
    POCKET_SSH: "pocket-test-host",
    POCKET_DIR: path.join(root, "server"),
    POCKET_APK_COMMIT: last,
    POCKET_KEYSTORE: path.join(root, "test.jks"),
    POCKET_KEYSTORE_PASSWORD: "test",
  };
  const run = async (
    args: string[] = [apk],
    extra: Record<string, string> = {},
  ): Promise<{ code: number; stdout: string; stderr: string }> => {
    try {
      const { stdout, stderr } = await sh(
        "bash",
        [path.join(repo, "deploy", "publish-apk.sh"), ...args],
        { env: { ...env, ...extra } },
      );
      return { code: 0, stdout, stderr };
    } catch (error) {
      return error as { code: number; stdout: string; stderr: string };
    }
  };
  const downloads = path.join(root, "server", "downloads");
  const calls = async () => (await readFile(log, "utf8")).trim().split("\n");
  const uploaded = async () => (await calls()).some((c) => c.startsWith("ssh"));
  return {
    root,
    repo,
    git,
    first,
    last,
    apk,
    bytes,
    downloads,
    calls,
    uploaded,
    run,
  };
}

// Each run starts git and a few dozen small processes.
describe("deploy/publish-apk.sh", { timeout: 30_000 }, () => {
  it("refuses an APK whose version code is lower than the published one, and uploads nothing", async () => {
    const w = await fakeWorld("publish-lower", { publishedCode: 500 });
    const result = await w.run();
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("lower than the published 500");
    expect(await w.uploaded()).toBe(false);
  });

  it("publishes the same or a higher version code than the published one", async () => {
    const w = await fakeWorld("publish-higher", { publishedCode: 2 });
    expect((await w.run()).code).toBe(0);
  });

  it("uploads the APK, then writes its release record beside it", async () => {
    const w = await fakeWorld("publish-ok");
    expect(await w.run()).toMatchObject({ code: 0, stderr: "" });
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
      versionCode: 2,
      versionName: "0.1.0",
      commit: w.last,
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

  it.each<[string, World, string]>([
    [
      "not signed with the release key",
      { cert: "0".repeat(64) },
      "release key",
    ],
    ["of another package", { package: "fr.example.other" }, "not fr.matth"],
    ["that is debuggable", { debuggable: true }, "debuggable"],
    ["with another commit's version code", { versionCode: 3 }, "is number 2"],
    [
      "that talks to another address",
      { bundle: "…http://10.0.2.2:3000…" },
      "doesn't talk to",
    ],
    [
      "with the development pages",
      { bundle: `${BUNDLE}POCKET_BENCH` },
      "development-only",
    ],
    [
      "of a commit production doesn't have yet",
      { deployed: "first" },
      "doesn't contain",
    ],
  ])(
    "uploads nothing, record included, for an APK %s",
    async (name, opts, said) => {
      const w = await fakeWorld(`refused-${name.replaceAll(/\W/g, "-")}`, opts);
      const result = await w.run();
      expect(result.code).toBe(1);
      expect(result.stderr).toContain(said);
      expect(await w.uploaded()).toBe(false);
    },
  );

  it("asks for the commit of an APK it didn't build, and takes one production already contains", async () => {
    const w = await fakeWorld("publish-commit", { versionCode: 1 });
    for (const commit of ["", "f".repeat(40)]) {
      const result = await w.run([w.apk], { POCKET_APK_COMMIT: commit });
      expect(result.code).toBe(1);
      expect(result.stderr).toMatch(/POCKET_APK_COMMIT|Not a commit/);
    }
    expect(await w.uploaded()).toBe(false);
    const result = await w.run([w.apk], {
      POCKET_APK_COMMIT: w.first.slice(0, 8),
    });
    expect(result.code).toBe(0);
    expect(
      JSON.parse(
        await readFile(path.join(w.downloads, "pocket.apk.json"), "utf8"),
      ).commit,
    ).toBe(w.first);
  });

  it("an upload that arrives cut leaves the published APK in place", async () => {
    const w = await fakeWorld("publish-cut", { arrives: 5 });
    await mkdir(w.downloads, { recursive: true });
    await writeFile(path.join(w.downloads, "pocket.apk"), "the published one");
    const result = await w.run();
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain("incomplete");
    expect(await readdir(w.downloads)).toEqual(["pocket.apk"]);
    expect(await readFile(path.join(w.downloads, "pocket.apk"), "utf8")).toBe(
      "the published one",
    );
  });

  it("a record that can't be written leaves the published APK in place", async () => {
    const w = await fakeWorld("publish-no-record");
    // Nothing can be written at a folder's path, as on a full disk.
    await mkdir(path.join(w.downloads, "pocket.apk.json.new"), {
      recursive: true,
    });
    await writeFile(path.join(w.downloads, "pocket.apk"), "the published one");
    expect((await w.run()).code).not.toBe(0);
    expect(await readFile(path.join(w.downloads, "pocket.apk"), "utf8")).toBe(
      "the published one",
    );
    expect(await readdir(w.downloads)).not.toContain("pocket.apk.new");
  });

  it("uploads nothing when production changed since the first look", async () => {
    const w = await fakeWorld("publish-meanwhile", { deployedMeanwhile: true });
    const result = await w.run();
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("changed");
    expect(await w.uploaded()).toBe(false);
  });

  it("refuses an empty path instead of building", async () => {
    const w = await fakeWorld("publish-empty");
    for (const args of [[""], ["--dry-run", ""]]) {
      const result = await w.run(args);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain("empty");
    }
    expect((await w.calls()).join("")).toBe("");
  });

  it("builds the committed tree on the lockfile, with none of this checkout's or shell's settings", async () => {
    const w = await fakeWorld("publish-build");
    await writeFile(
      path.join(w.repo, "apps", "mobile", ".env"),
      "EXPO_PUBLIC_POCKET_BENCH=1\n",
    );
    const result = await w.run([], {
      EXPO_PUBLIC_POCKET_BENCH: "1",
      EXPO_PUBLIC_API_URL: "http://10.0.2.2:3000",
      NODE_OPTIONS: "",
      SOME_SETTING: "x",
    });
    expect(result).toMatchObject({ code: 0, stderr: "" });
    expect((await w.calls()).filter((c) => /^(pnpm|gradlew)/.test(c))).toEqual([
      "pnpm install --frozen-lockfile",
      "pnpm exec expo prebuild --platform android --clean",
      "gradlew --no-daemon assembleRelease -PreactNativeArchitectures=arm64-v8a",
    ]);
    const env = await readFile(path.join(w.root, "build.env"), "utf8");
    expect(env).toContain("EXPO_PUBLIC_API_URL=https://pocket-app.fr\n");
    expect(env).toContain("POCKET_VERSION_CODE=2\n");
    expect(env).not.toMatch(/BENCH|NODE_OPTIONS|SOME_SETTING|POCKET_SSH/);
    expect(
      await readFile(path.join(w.root, "build.files"), "utf8"),
    ).not.toMatch(/^\.env$/m);
    expect(await readFile(path.join(w.downloads, "pocket.apk"), "utf8")).toBe(
      "built",
    );
    // The build's worktree is gone.
    expect((await w.git("worktree", "list")).split("\n")).toHaveLength(1);
  });

  it("--dry-run builds and checks, and touches no network", async () => {
    const w = await fakeWorld("publish-dry", { deployed: "first" });
    const result = await w.run(["--dry-run"]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(`"commit":"${w.last}"`);
    expect((await w.calls()).filter((c) => /^(ssh|curl)/.test(c))).toEqual([]);
    expect((await w.run(["--dryrun"])).code).toBe(1);
  });

  it("pins the app's own package name", async () => {
    const app = JSON.parse(await readFile(APP_JSON, "utf8")).expo.android;
    expect(await readFile(SCRIPT, "utf8")).toContain(
      `\nPACKAGE=${app.package}\n`,
    );
  });
});

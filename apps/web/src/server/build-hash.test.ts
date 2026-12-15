// The published build hash (Phase 7 plan, Task S2; local-first design §10,
// _A build hash per deploy_): `deploy/build-hash.sh` lists the SHA-256 of
// every static file the web image serves, which deploy.sh writes beside the
// APK and `GET /api/build-hash.txt` answers. Run here on a fake build.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

const SCRIPT = fileURLToPath(
  new URL("../../../../deploy/build-hash.sh", import.meta.url),
);

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

function fakeBuild(): string {
  const app = mkdtempSync(join(tmpdir(), "pocket-build-"));
  const files: Record<string, string> = {
    ".next/static/chunks/b.js": "console.log('b')",
    ".next/static/chunks/a.js": "console.log('a')",
    ".next/static/media/font.woff2": "font",
    "public/robots.txt": "User-agent: *",
    // The app-route icons (app/favicon.ico, icon.svg), served from their
    // prerendered bodies at /favicon.ico and /icon.svg.
    ".next/server/app/favicon.ico.body": "ico",
    ".next/server/app/icon.svg.body": "<svg/>",
    // Not served as static files: left out.
    ".next/server/app/page.js": "server",
    ".next/server/app/icon.svg/route.js": "route",
  };
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(app, path, ".."), { recursive: true });
    writeFileSync(join(app, path), content);
  }
  return app;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("deploy/build-hash.sh", () => {
  it("prints the version, then the SHA-256 and URL path of every static file, sorted", () => {
    const app = fakeBuild();
    const out = execFileSync("bash", [SCRIPT, app, "0da9b433"], {
      encoding: "utf8",
    });
    expect(out).toBe(
      [
        "# Pocket 0da9b433: SHA-256 of every static file the web serves",
        `${sha("console.log('a')")}  /_next/static/chunks/a.js`,
        `${sha("console.log('b')")}  /_next/static/chunks/b.js`,
        `${sha("font")}  /_next/static/media/font.woff2`,
        `${sha("ico")}  /favicon.ico`,
        `${sha("<svg/>")}  /icon.svg`,
        `${sha("User-agent: *")}  /robots.txt`,
        "",
      ].join("\n"),
    );
    rmSync(app, { recursive: true });
  });

  it("fails on a file it can't read, never printing an empty hash", () => {
    const app = fakeBuild();
    const file = join(app, ".next/static/chunks/a.js");
    chmodSync(file, 0o000);
    try {
      expect(() =>
        execFileSync("bash", [SCRIPT, app, "0da9b433"], { stdio: "pipe" }),
      ).toThrow();
    } finally {
      chmodSync(file, 0o644);
      rmSync(app, { recursive: true });
    }
  });

  it("fails without a static folder, so a deploy never publishes an empty list", () => {
    const app = mkdtempSync(join(tmpdir(), "pocket-build-"));
    expect(() =>
      execFileSync("bash", [SCRIPT, app, "0da9b433"], { stdio: "pipe" }),
    ).toThrow();
    rmSync(app, { recursive: true });
  });
});

describe("GET /api/build-hash.txt", () => {
  it("answers the published list as text, never cached; 404 before the first", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pocket-downloads-"));
    vi.stubEnv("POCKET_APK_FILE", join(dir, "pocket.apk"));
    const { GET } = await import("@/app/api/build-hash.txt/route");
    const missing = await GET(
      new Request("http://localhost:3000/api/build-hash.txt"),
    );
    expect(missing.status).toBe(404);

    const list =
      "# Pocket 0da9b433: SHA-256 of every static file the web serves\n";
    writeFileSync(join(dir, "build-hash.txt"), list);
    const res = await GET(
      new Request("http://localhost:3000/api/build-hash.txt"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe(list);
    rmSync(dir, { recursive: true });
  });
});

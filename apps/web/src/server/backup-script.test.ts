// deploy/backup.sh's dumps are the owner's only (Phase 7 plan, Task S4): the
// VPS is shared with other projects and their users, and a dump holds the
// account rows (and, until CD1 step 2, the Phase 6 budget in clear). Run here
// with a stand-in `docker` that prints a dump.
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(
  new URL("../../../../deploy/backup.sh", import.meta.url),
);

const mode = (path: string) => statSync(path).mode & 0o777;

describe("deploy/backup.sh", () => {
  it("writes each dump readable by its owner only, in a folder only they can open", () => {
    const root = mkdtempSync(join(tmpdir(), "pocket-backup-"));
    const bin = join(root, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "docker"), "#!/bin/sh\necho '-- dump'\n");
    chmodSync(join(bin, "docker"), 0o755);
    const out = join(root, "backups");
    // An existing folder, as the VPS's: made 755 by hand.
    mkdirSync(out, { mode: 0o755 });
    const old = join(out, "pocket-20261220-031500.sql.gz.partial");
    writeFileSync(old, "rows");
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    utimesSync(old, twoDaysAgo, twoDaysAgo);
    writeFileSync(join(out, "pocket-20261224-031500.sql.gz.partial"), "rows");
    execFileSync("bash", [SCRIPT], {
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        POCKET_DIR: root,
        POCKET_BACKUP_DIR: out,
      },
      stdio: "pipe",
    });
    // What an earlier run cut off left, and one still being written.
    expect(readdirSync(out).filter((f) => f.endsWith(".partial"))).toEqual([
      "pocket-20261224-031500.sql.gz.partial",
    ]);
    const dumps = readdirSync(out).filter((f) => f.endsWith(".sql.gz"));
    expect(dumps).toHaveLength(1);
    expect(mode(join(out, dumps[0] ?? ""))).toBe(0o600);
    expect(mode(out)).toBe(0o700);
    rmSync(root, { recursive: true });
  });
});

describe("the Postgres image", () => {
  it("is the same digest in production, development and the tests", () => {
    const images = [
      "compose.prod.yml",
      "docker-compose.yml",
      "scripts/swarm/test-db.sh",
      "deploy/admin/smoke.sh",
    ].map((path) => {
      const text = readFileSync(
        fileURLToPath(new URL(`../../../../${path}`, import.meta.url)),
        "utf8",
      );
      return /postgres:18-alpine@sha256:[0-9a-f]{64}/.exec(text)?.[0];
    });
    expect(images[0]).toBeDefined();
    expect(new Set(images).size).toBe(1);
  });
});

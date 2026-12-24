import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { dir, read, resolve } from "./catalog.mjs";

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 24 * 1024 * 1024 })
    .split("\0")
    .filter(Boolean);
const registry = `${dir}/coverage/surfaces.json`;
const decisions = ["reuse", "extend", "unchanged", "native", "none"];
export const digest = (source) =>
  createHash("sha256").update(source).digest("hex");
/**
 * The IDs a new receipt keeps: the file's earlier ones, then the new ones,
 * each once. A receipt records what was consulted for one change, so a later
 * change never erases an earlier one's IDs unless `replace` says so.
 */
export function receiptIds(old, ids, { replace = false } = {}) {
  return [...new Set([...(replace ? [] : (old?.ids ?? [])), ...(ids ?? [])])];
}
/**
 * A `native` or `none` receipt must match every ID's platform decision.
 * When the clash comes from an ID merged in from the earlier receipt (not
 * one given now), says so and names `--replace`; null otherwise.
 */
export function replaceHint(path, receipt, old, rowOf) {
  if (receipt.replace || !["native", "none"].includes(receipt.decision))
    return null;
  const k = platform(path);
  const given = new Set(receipt.ids ?? []);
  const clash = (old?.ids ?? []).filter(
    (id) =>
      !given.has(id) && k && rowOf(id) && rowOf(id)[k] !== receipt.decision,
  );
  return clash.length
    ? `${path} keeps ${clash.join(", ")} from its earlier receipt, which can't take a ${receipt.decision} decision. Pass --replace to record only the IDs given now, and say in --reason why the earlier ones left.`
    : null;
}
/** Per file still in `after`, the IDs it had in `before` and no longer has. */
export function droppedIds(before, after) {
  const out = {};
  for (const [path, entry] of Object.entries(after)) {
    const now = new Set(entry?.ids ?? []);
    const lost = (before[path]?.ids ?? []).filter((id) => !now.has(id));
    if (lost.length) out[path] = lost;
  }
  return out;
}
function registryAt(commit) {
  try {
    return JSON.parse(
      execFileSync("git", ["show", `${commit}:${registry}`], {
        encoding: "utf8",
        maxBuffer: 24 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      }),
    );
  } catch {
    return {};
  }
}
export function candidates() {
  return git(
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    "apps/web/src",
    "apps/mobile/src",
    "packages/shared/src/ui",
    "docs/design/tokens.json",
  )
    .filter(
      (path) =>
        existsSync(path) &&
        !/(?:\.(?:test|spec|testing)\.|\/(?:dev|test)\/)/.test(path),
    )
    .filter(
      (path) =>
        /\.(jsx|tsx|css)$/.test(path) ||
        path.endsWith("tokens.json") ||
        (/\.[jt]s$/.test(path) &&
          (/motion|swipe|haptic|arrival|snackbar|cross-fade|press\.|transition|splash|own-change|drag-down/i.test(
            path,
          ) ||
            /with(?:Spring|Timing|Delay)\(|\b(?:haptic|springFor|springLayout|useReducedMotion)\(|\.animate\(/.test(
              read(path),
            ))),
    );
}
export function risk(source) {
  // Compare individual expressions so an existing duration elsewhere cannot mask a new call.
  return Array.from(
    source.matchAll(
      /(?:\b(?:transition|animation)(?:-duration|-delay)?\s*:[^;{}]*?(?<![\w.])(?:[1-9]\d*(?:\.\d+)?|0?\.\d+)m?s\b|\bduration\s*:\s*\d+(?:\.\d+)?\b|\b(?:duration|delay)-(?:\d+\b|\[[.\d]+m?s\])|\bwithSpring\s*\([^),]*,\s*\{|\b(?:Vibration\.vibrate|navigator\.vibrate|performAndroidHapticsAsync|impactAsync|notificationAsync)\s*\()/gm,
    ),
    (m) => m[0].trim(),
  ).sort();
}
export function defaultArea(file) {
  const groups = {
    navigation: "bars|navigation|layout",
    home: "home|splash",
    add: "add",
    plan: "plan",
    activity: "activity|transaction",
    accounts: "accounts|pots|loans",
    setup: "setup",
    ahead: "ahead|subscriptions",
    reports: "reports",
    close: "close",
    "check-in": "checkin|check-in",
    settings: "settings|notifications|update",
    safety: "safety|restore",
    recovery: "phrase|words",
    sync: "sync",
    devices: "pair|devices|keys|unlock",
    "sign-in": "sign-in|connexion|migration|first-run|account/",
  };
  for (const [key, pattern] of Object.entries(groups))
    if (new RegExp(`/(${pattern})`, "i").test(file)) return key;
  return "controls";
}
const platform = (path) =>
  path.startsWith("apps/mobile")
    ? "android"
    : path.startsWith("apps/web")
      ? "web"
      : null;
export function applicable(a, path, row, area) {
  const k = platform(path);
  return (
    (!k || row[k] !== "n/a") &&
    (row.id.startsWith(`${area}.`) ||
      row.id.startsWith("controls.") ||
      area === "controls" ||
      resolve(a, row).owners[k]?.includes(path))
  );
}
export function assess(a, path, hash, r) {
  assert(
    r && r.digest === hash,
    `${path} needs motion evidence for this revision`,
  );
  assert(a.areas[r.area ?? defaultArea(path)], `unregistered area ${path}`);
  assert(
    decisions.includes(r.decision) &&
      r.ids?.length &&
      r.reason?.trim() &&
      r.evidence?.trim(),
    `${path} requires decision, IDs, reason and evidence`,
  );
  for (const id of r.ids) {
    const row = a.rows.find((t) => t.id === id);
    assert(
      row && resolve(a, row).status === "approved",
      `${path} unknown or unapproved ${id}`,
    );
    assert(
      applicable(a, path, row, r.area ?? defaultArea(path)),
      `${path} unrelated interaction ${id}`,
    );
    if (["none", "native"].includes(r.decision))
      assert(
        row[platform(path)] === r.decision,
        `${path} incompatible decision ${id}`,
      );
  }
}
export function impact(a, { base, record, check = false } = {}) {
  const entries = JSON.parse(read(registry)),
    files = new Set(candidates());
  const since = base ? git("merge-base", base, "HEAD")[0].trim() : null;
  const changed = new Set(
    since
      ? [
          ...git("diff", "--name-only", "--no-renames", "-z", since, "--"),
          ...git(
            "ls-files",
            "--others",
            "--exclude-standard",
            "-z",
            "--",
            "apps/web/src",
            "apps/mobile/src",
            "packages/shared/src/ui",
          ),
        ]
      : [],
  );
  const failures = [],
    lines = [];
  const scope = new Set(record?.files ?? []);
  for (const path of new Set([...Object.keys(entries), ...files])) {
    const old = entries[path];
    const content = files.has(path) ? read(path) : null;
    const hash = content === null ? "removed" : digest(content);
    const area =
      record?.area && scope.has(path)
        ? record.area
        : (old?.area ?? defaultArea(path));
    if (!a.areas[area]) failures.push(`unknown area ${area}`);
    if (hash !== old?.digest || changed.has(path)) {
      const owners = a.rows
        .filter(
          (r) =>
            applicable(a, path, r, area) &&
            Object.values(resolve(a, r).owners).some((list) =>
              list.includes(path),
            ),
        )
        .map((r) => r.id);
      lines.push(
        path +
          " · " +
          area +
          " · " +
          (old?.ids?.join(", ") ||
            owners.slice(0, 8).join(", ") ||
            `see motion:find ${area}`) +
          (old?.digest !== hash
            ? " · evidence needed"
            : ` · ${old.decision ?? "baseline"}`),
      );
    }
    if (content !== null) {
      const remaining = [...(old?.legacy ?? [])];
      for (const v of risk(content)) {
        const index = remaining.indexOf(v);
        if (index === -1)
          failures.push(`${path} new raw motion or haptic: ${v}`);
        else remaining.splice(index, 1);
      }
      if (
        /(?:import|require).*motion-library\.html|(?:import|require).*design\/motion\/preview/.test(
          content,
        )
      )
        failures.push(`${path} imports a documentation preview`);
    }
    if (record && scope.delete(path)) {
      const { files: _, ...receipt } = record;
      const { replace, ...kept } = receipt;
      const next = {
        ...kept,
        ids: receiptIds(old, receipt.ids, { replace }),
        area,
        digest: hash,
      };
      if (content && risk(content).length) next.legacy = risk(content);
      const hint = replaceHint(path, receipt, old, (id) =>
        a.rows.find((t) => t.id === id),
      );
      if (hint) throw Error(hint);
      assess(a, path, hash, next);
      entries[path] = next;
    } else if (check) {
      try {
        if (old?.baseline) {
          assert(old.digest === hash, `${path} changed without evidence`);
          assert(!old.decision, `${path} invalid baseline`);
        } else assess(a, path, hash, old);
      } catch (e) {
        failures.push(e.message);
      }
    }
  }
  if (since)
    for (const [path, ids] of Object.entries(
      droppedIds(registryAt(since), entries),
    ))
      lines.push(
        `${path} · dropped ${ids.join(", ")} since ${base} · check the receipt`,
      );
  if (scope.size)
    failures.push(`not a motion surface: ${[...scope].join(", ")}`);
  if ((check || record) && failures.length)
    throw Error(
      failures.join("\n") +
        "\nRun pnpm motion:impact and follow docs/design/motion/references/review.md",
    );
  if (record) {
    writeFileSync(registry, `${JSON.stringify(entries, null, 2)}\n`);
    execFileSync("pnpm", ["exec", "biome", "format", "--write", registry], {
      stdio: "pipe",
    });
  }
  return lines;
}

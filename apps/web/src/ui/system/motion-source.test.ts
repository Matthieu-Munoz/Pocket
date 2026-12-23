// M1: a screen writes no duration and no curve of its own. Every timing in
// apps/web/src comes from the tokens, through the shared classes and helpers
// (globals.css, objects.css, ui/system). As Android's ui/motion.test.ts.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = new URL("../../", import.meta.url);

/** A file's code without its comments, which may name a duration. */
const code = (file: string) =>
  readFileSync(new URL(file, src), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");

const files = readdirSync(src, { recursive: true, encoding: "utf8" })
  .filter((f) => /\.(tsx?|css)$/.test(f) && !/\.(test|testing)\./.test(f))
  .filter((f) => !f.startsWith("app/api/") && !f.startsWith("server/"));

const RAW: { css?: RegExp; ts?: RegExp; both?: RegExp }[] = [
  { both: /cubic-bezier\([^)]*\)|\bsteps\([^)]*\)/g },
  // A duration or a delay: `0s` and a `0ms` fallback are none.
  { css: /(?<![\w.-])(?:0?\.\d+|[1-9][\d.]*)m?s\b/g },
  { css: /(?<=(?:transition|animation)[^;{}]*\s)ease(?:-in|-out|-in-out)?\b/g },
  // Tailwind's own names: --ease-* is reset, so ease-out makes no CSS.
  { ts: /(?<=[`\s:]|(?<!easing: )["'])ease-(?:in-out|in|out|linear)\b(?!-)/g },
  { ts: /(?<!-)\b(?:duration|delay)-(?:\d+|\[[^\]]*\d[^\]]*\])/g },
  { ts: /\[(?:transition|animation)[\w-]*:[^\]]*?\d[\d.]*m?s\b[^\]]*\]/g },
  // element.animate and inline styles.
  {
    ts: /(?<![-\w])(?:duration|delay|easing)\s*:\s*(?:[1-9.]|["'`](?!0m?s))[^,}\n]*/g,
  },
];

/**
 * Today's offenders, for the lanes that own them to empty; a new one fails at
 * once, a removed one must be taken off. What stays says why.
 */
const ALLOWED: Record<string, string[]> = {
  // Stays until it has a token (asked for): the hover hint's patience.
  "app/globals.css": ["500ms"],
  // sharedAxis (screen-arrival-logic) is its slide.
  "app/(app)/plan/plan-screen.tsx": [
    "cubic-bezier(.2,0,0,1)",
    'easing: "cubic-bezier(.2',
  ],
  // `ease-out` makes no CSS (WF15): m-bar-plan.
  "ui/activity/activity-pocket.tsx": ["ease-out"],
  "ui/ahead/forecast.tsx": ["ease-out"],
  // The wait before a slow close says so.
  "ui/close/close-loading.tsx": ["[animation-delay:2s]"],
  // `timing()` is webSpring(name, budget).
  "ui/close/slip-pocket.tsx": ["ease-out"],
  // m-bar-plan; the saved mark's fade.
  "ui/plan/plan.css": ["cubic-bezier(0.2, 0, 0, 1)", "ease-in"],
};

it("no source writes a raw duration or curve", () => {
  const found: Record<string, string[]> = {};
  for (const file of files) {
    const text = code(file);
    const kind = file.endsWith(".css") ? "css" : "ts";
    const hits = RAW.flatMap((rule) => {
      const pattern = rule.both ?? rule[kind];
      return pattern ? [...text.matchAll(pattern)].map((m) => m[0].trim()) : [];
    });
    if (hits.length > 0) found[file] = hits.sort();
  }
  expect(found).toEqual(ALLOWED);
});

describe("the scan sees what it is for", () => {
  it.each([
    ["css", "a { transition: width 200ms ease-in; }", 2],
    [
      "css",
      "a { transition: width var(--duration-exit) var(--easing-exit); }",
      0,
    ],
    ["ts", `cx("motion-safe:ease-out duration-200")`, 2],
    [
      "ts",
      `cx("duration-(--duration-exit) ease-exit ease-(--easing-exit)")`,
      0,
    ],
    ["ts", `el.animate(f, { duration: 200, easing: "ease-out" })`, 2],
    ["ts", "el.animate(f, { duration: clockValue(key), easing })", 0],
  ] as const)("%s: %s", (kind, text, count) => {
    const hits = RAW.flatMap((rule) => {
      const pattern = rule.both ?? rule[kind];
      return pattern ? [...text.matchAll(pattern)].map((m) => m[0]) : [];
    });
    expect(hits.length).toBe(count);
  });
});

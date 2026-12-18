// À venir as the lock draws it (findings ledger WM1, WM4, WM6–WM9, WM14,
// WM15, WP-04, AP-12): rendered on the example world, and its folder scanned.
import { readdirSync, readFileSync } from "node:fs";
import {
  endOfMonthText,
  type IsoDate,
  type LocalState,
  OUTLOOK_COPY,
  outlook,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { logAutomaticForTest, TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const today = "2026-12-10" as IsoDate;
const store = new TestStore(exampleWorld, today);
logAutomaticForTest(store, today);
let loaded = true;

vi.mock("next/navigation", () => ({
  usePathname: () => "/ahead",
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/ui/close/months-store", () => ({
  useToday: () => today,
  useRun: () => async () => ({}),
  useMonthsBundle: <T,>(bundle: (s: LocalState) => T) =>
    loaded ? bundle(store.state) : null,
}));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show: () => {} }),
}));

const { ComingContent } = await import("./ahead-content");
const html = () => renderToStaticMarkup(<ComingContent />);

beforeEach(() => {
  loaded = true;
});

describe("loading (WM8)", () => {
  it("holds still in the real pocket and says so only to a reader", () => {
    loaded = false;
    const out = html();
    expect(out).toContain("obj-pocket");
    expect(out.match(/role="status"/g)).toHaveLength(1);
    expect(out).toContain('<p class="sr-only" role="status">Chargement…</p>');
    expect(out).toMatch(/aria-hidden="true" data-skeleton=""/);
    expect(
      out.replace(/<p class="sr-only"[^>]*>[^<]*<\/p>/g, ""),
    ).not.toContain("Chargement");
  });
});

describe("the year (WM1, WM4, WM7, WM14, WM15, AP-12)", () => {
  it("labels the scrubber with the lock's words", () => {
    expect(html()).toContain(`aria-label="${OUTLOOK_COPY.linesMonth}"`);
  });

  it("titles its sections from OUTLOOK_COPY, without Plan's stylesheet", () => {
    const out = html();
    for (const title of [OUTLOOK_COPY.months, OUTLOOK_COPY.byLine])
      expect(out).toContain(`>${title}</h2>`);
    expect(out).not.toMatch(/plan-heading|plan-pocket|\[&amp;_\.plan-figure\]/);
  });

  it("draws the month level and its track in the month roles", () => {
    const out = html();
    expect(out).toContain("bg-month-level-track");
    expect(out).toMatch(/obj-level bg-month-level[" ]/);
    expect(out).not.toMatch(/bg-primary\/(8|18)/);
  });

  it("rules the line rows in the locks' rule colour", () => {
    expect(html()).toMatch(
      /data-line=""[^>]*border-rule|border-rule[^>]*data-line=""/,
    );
  });

  it("writes the planned amount as a regular pencil caption under the amount", () => {
    const out = html();
    const sur = out.match(/<span class="([^"]*)">sur /)?.[1] ?? "";
    expect(sur).toContain("text-object-caption");
    expect(sur).toContain("text-pencil");
  });

  it("ends a month with the shared end-of-month sentence", () => {
    const view = outlook(store.state, today);
    if (view.kind !== "plan") throw Error("empty");
    const text = html().replace(/<[^>]+>/g, "");
    const sentence = view.months.map(endOfMonthText).find(Boolean);
    expect(sentence).toBeTruthy();
    expect(text).toContain(sentence);
    expect(text).not.toContain("À la fin du mois ·");
  });
});

describe("the folder (WM6, WM7, RC9, RC14)", () => {
  const dir = new URL(".", import.meta.url);
  const sources = readdirSync(dir)
    .filter((f) => /\.tsx$/.test(f) && !f.includes(".test."))
    .map((f) => ({ f, text: readFileSync(new URL(f, dir), "utf8") }));

  it("builds no raw input or select outside the kit's PickRow", () => {
    for (const { f, text } of sources) {
      const fields = text.match(/<(input|select)\b/g) ?? [];
      const picked = text.match(/<PickRow\b[^>]*>\s*<(input|select)\b/g) ?? [];
      expect(fields.length, f).toBe(picked.length);
    }
  });

  it("writes no French text inline in JSX or string props", () => {
    const french = /[A-Za-zÀ-ÿ’]*[àâçéèêëîïôûùüÿœÀÉÈ’][A-Za-zÀ-ÿ’]*/;
    for (const { f, text } of sources) {
      const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      const jsxText =
        code.match(/>\s*[^<>{}=;()]*[A-Za-zÀ-ÿ]{3,}[^<>{}]*</g) ?? [];
      const literals = code.match(/"[^"\n]*"|`[^`\n]*`/g) ?? [];
      const words = [...jsxText, ...literals].filter(
        (s) => french.test(s) || /^>\s*[A-Z][a-z]+ [a-z]/.test(s),
      );
      expect(words, f).toEqual([]);
    }
  });
});

// The sign-in gate covers every screen (screens/sign-in.md: an Android
// launch with no session goes to the sign-in screen). Expo Router 58 guards
// only the screens declared inside `Stack.Protected` and adds every other
// file under `src/app` unguarded, so a reminder's `pocket://point` or
// `pocket://cloture` would open the check-in or the close over the data with
// nobody signed in. The root stack's routes are read from the folder here, so
// a new screen can't be added without choosing its side.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OPEN_ROUTES, SIGNED_IN_ROUTES } from "./routes";

const APP = decodeURIComponent(new URL("../../app/", import.meta.url).pathname);

/** The root stack's route names: a folder with its own layout is one route. */
function rootRoutes(dir = APP, prefix = ""): string[] {
  const names: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      const files = readdirSync(join(dir, entry.name));
      if (files.includes("_layout.tsx")) names.push(rel);
      else names.push(...rootRoutes(join(dir, entry.name), rel));
      continue;
    }
    if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name))
      continue;
    if (entry.name.startsWith("_") || entry.name.startsWith("+")) continue;
    names.push(rel.replace(/\.tsx?$/, ""));
  }
  return names;
}

describe("The sign-in gate", () => {
  it("guards every screen of the app but the sign-in screen and the dev doors", () => {
    const declared = [...SIGNED_IN_ROUTES, ...OPEN_ROUTES].sort();
    expect(declared).toEqual(rootRoutes().sort());
    expect(new Set(declared).size).toBe(declared.length);
  });

  it("guards the screens a reminder or a link opens", () => {
    for (const route of [
      "(tabs)",
      "add",
      "check-in",
      "close/[month]",
      "after-close/[month]",
      "setup/[step]",
      "transaction/[id]",
      "settings",
    ])
      expect(SIGNED_IN_ROUTES).toContain(route);
  });

  it("leaves open only the sign-in screen and the dev doors (no app data, dev builds only)", () => {
    expect([...OPEN_ROUTES].sort()).toEqual([
      "dev/crypto-selftest",
      "dev/store-bench",
      "sign-in",
    ]);
    // The dev seed writes the budget: behind the gate (dev builds only).
    expect(SIGNED_IN_ROUTES).toContain("dev/seed-local");
  });
});

describe("The root layout", () => {
  it("declares the gate's screens from this list, inside Stack.Protected", () => {
    const layout = readFileSync(join(APP, "_layout.tsx"), "utf8");
    const gate = layout.slice(
      layout.indexOf("<Stack.Protected"),
      layout.indexOf("</Stack.Protected>"),
    );
    expect(gate).toContain("SIGNED_IN_ROUTES.map(");
    // No screen declared by hand, which would sit outside the list.
    expect(layout).not.toMatch(/<Stack\.Screen\s+name="/);
  });
});

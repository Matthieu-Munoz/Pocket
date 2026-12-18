// WS-02 and WP-10 (RC16): setup opens Comptes' account and pot forms and
// Plan's locked line editor; no step keeps a copy of its own.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = __dirname;
const steps = readdirSync(dir).filter(
  (f) => f.endsWith(".tsx") && !f.includes(".test."),
);
const source = (f: string) => readFileSync(join(dir, f), "utf8");

describe("setup's steps reuse the locked forms", () => {
  it.each(steps)("%s declares no form of its own", (file) => {
    expect(source(file)).not.toMatch(/function (Account|Pot|Line)Form\b/);
  });

  it.each(["accounts-step.tsx", "pots-step.tsx", "lines-step.tsx"])(
    "%s draws no form element itself",
    (file) => {
      expect(source(file)).not.toMatch(/<form\b/);
    },
  );

  it("step 2 and step 3 open Comptes' forms", () => {
    expect(source("accounts-step.tsx")).toMatch(
      /import \{[^}]*\bAccountForm\b[^}]*\} from "@\/ui\/accounts\/dialogs"/,
    );
    expect(source("pots-step.tsx")).toMatch(
      /import \{[^}]*\bPotForm\b[^}]*\} from "@\/ui\/accounts\/dialogs"/,
    );
  });

  it("step 5 gives the line editor the month, so it opens its locked branch", () => {
    expect(source("lines-step.tsx")).toMatch(/input: data\.input/);
    expect(source("lines-step.tsx")).not.toMatch(/LineRow/);
  });
});

// Step 1's day labels are Réglages' and the account form's, from
// @pocket/shared's account-month (WP-20): never rewritten here.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./start-day-step.tsx", import.meta.url),
  "utf8",
);

describe("StartDayStep's words", () => {
  it("takes the days and the legend from account-month", () => {
    expect(source).toMatch(/ACCOUNT_START_OPTIONS/);
    expect(source).toMatch(/ACCOUNT_MONTH_COPY\.label/);
  });
  it("writes no day label of its own", () => {
    expect(source).not.toMatch(/"Le 1er du mois"|`Le \$\{/);
  });
});

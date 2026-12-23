import type { MonthKey } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AccountAmount, accountMotion } from "./account-balance";

const month = "2026-12" as MonthKey;
const from = "1 482,35 €",
  to = "1 481,35 €";
it("reuses the digit roll only for the correction on this account", () => {
  expect(accountMotion(month, from, to, to, false)).toMatchObject({
    kind: "roll",
    from,
  });
  expect(accountMotion(month, from, to, null, false)?.kind).toBe("fade");
  expect(accountMotion(month, from, to, "1 485,35 €", false)?.kind).toBe(
    "fade",
  );
  expect(accountMotion(month, to, to, to, false)).toBeNull();
  // Reduced motion keeps the fade (M9).
  expect(accountMotion(month, from, to, to, true)?.kind).toBe("fade");
  expect(accountMotion(month, from, `−${from}`, `−${from}`, false)?.kind).toBe(
    "fade",
  );
});
it("draws the exact still amount when mounted, even with a prior receipt", () => {
  const html = renderToStaticMarkup(
    <AccountAmount month={month} text={to} confirmed={to} editing={false} />,
  );
  expect(html).toContain(
    `1<span class="money-sep">\u202f</span>481<small>,35\u00a0€</small>`,
  );
  expect(html).not.toContain("m-hero-digit");
});
it("uses the quiet change for corrections crossing zero, even when digits change", () => {
  for (const [a, b] of [
    [from, `−${to}`],
    [`−${to}`, from],
    ["0,00 €", to],
    [to, "0,00 €"],
  ] as const) {
    expect(accountMotion(month, a, b, b, false)?.kind).toBe("fade");
  }
});

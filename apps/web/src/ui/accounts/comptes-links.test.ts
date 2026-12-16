import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { expect, it } from "vitest";
import { parseActivityQuery } from "@/ui/activity/query";
import {
  accountActivity,
  requestedPending,
  transferHref,
} from "./comptes-links";

it("opens all periods for the subject or the actual operation including a previous month", () => {
  for (const [kind, id, field] of [
    ["account", X.accounts.livretA, "accounts"],
    ["pot", X.pots.voyage, "pots"],
    ["line", X.lines.pretAuto, "lines"],
  ] as const) {
    const href = accountActivity({ kind, id });
    expect(href.startsWith("/activity?")).toBe(true);
    const query = (url: string) =>
      parseActivityQuery(
        Object.fromEntries(new URL(url, "https://localhost").searchParams),
      );
    expect(query(href)).toMatchObject({
      period: "all",
      tx: null,
      [field]: [id],
    });
    expect(
      query(accountActivity({ kind, id }, X.transactions.billetsDeTrain)),
    ).toMatchObject({
      period: "all",
      tx: X.transactions.billetsDeTrain,
      [field]: [id],
    });
  }
});
it("keeps the existing anchor and identifies only the requested transfer", () => {
  const id = X.pendingTransfers.voyageBilletsDeTrain;
  expect(transferHref()).toBe("/accounts#virements");
  expect(transferHref(id)).toBe(`/accounts?pending=${id}#virements`);
  expect(requestedPending(new URLSearchParams(`pending=${id}`))).toBe(id);
  expect(
    requestedPending(new URLSearchParams("pending=missing")),
  ).toBeUndefined();
  expect(requestedPending(new URLSearchParams())).toBeUndefined();
});

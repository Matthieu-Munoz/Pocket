// Abonnements against its lock (WP-05, WP-06, WP-14, RW7): the lock's
// words from SUBSCRIPTIONS_COPY, pick rows in the new sheet, the days as
// _1er_ … _31_, and Plan's list-detail grid.

import { readFileSync } from "node:fs";
import {
  SUBSCRIPTIONS_COPY as C,
  type IsoDate,
  type MonthKey,
  type Renewal,
  renewals,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LIST_DETAIL } from "@/ui/objects/page-column";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { inPlanNote, priceNote, SubscriptionForm } from "./subscription-form";
import { SubscriptionsScreen } from "./subscriptions-screen";

vi.mock("next/navigation", () => ({
  usePathname: () => "/subscriptions",
  useRouter: () => ({ push() {}, replace() {} }),
}));

const view = renewals(stateFromWorld(exampleWorld), "2026-12-15" as IsoDate);
if (!view) throw new Error("no plan in the example world");
const plain = (s: string) => s.replace(/[  ]/g, " ");
const render = (node: ReactNode) =>
  plain(
    renderToStaticMarkup(
      <WithLocalStore>
        <SnackbarProvider>{node}</SnackbarProvider>
      </WithLocalStore>,
    ),
  );

describe("SubscriptionsScreen", () => {
  it("lays the pocket and the list on Plan's list-detail grid", () => {
    const html = render(<SubscriptionsScreen view={view} />);
    expect(html).toContain(`class="${LIST_DETAIL}`);
  });

  it("spreads its twelve month initials without a fixed gap (fits at 200 % zoom)", () => {
    // A gap-x-2 between twelve initials needs 197px; the pocket has 123px
    // at 195px. The blank is À venir's, between its two axis months.
    const html = render(<SubscriptionsScreen view={view} />);
    const row = html.match(
      /<div aria-hidden="true" class="mt-1 flex justify-between([^"]*)">(?:<span class="flex-1 text-center uppercase">)/,
    );
    expect(row).not.toBeNull();
    expect(row?.[1]).not.toContain("gap-x-");
  });

  it("with none yet, says the lock's one sentence and offers to add one", () => {
    const html = render(
      <SubscriptionsScreen view={{ ...view, rows: [], stopped: [] }} />,
    );
    expect(html).toContain(C.empty);
    expect(html).toContain(`>${C.add}<`);
    expect(html).not.toContain("Aucun abonnement");
  });
});

describe("what a row opens (actions round)", () => {
  const [row] = view.rows;
  if (!row) throw new Error("no row");
  const corrected = {
    date: "2026-12-15",
    amount: 1499,
  } as unknown as NonNullable<Renewal["corrected"]>;
  const once = {
    lineId: row.line.id,
    month: "2026-12" as MonthKey,
    amount: 1499,
    was: null,
  };

  it("a stopped one opens too, on its payments and its line, beside Reprendre (PL-80)", () => {
    const stopped = { ...row, stopped: true, since: "2026-10-15" as IsoDate };
    const html = render(
      <SubscriptionsScreen view={{ ...view, rows: [], stopped: [stopped] }} />,
    );
    expect(html).toMatch(
      /<button type="button" aria-expanded="false"[^>]*><strong/,
    );
    expect(html).toContain(`/activity?period=all&amp;line=${row.line.id}`);
    expect(html).toContain(
      `/plan?line=${row.line.id}&amp;source=subscriptions`,
    );
    expect(html).toContain(`>${C.resume}<`);
  });

  it("says a dearer price can be once only, never for one that fell (PL-78)", () => {
    const shown = (paid: typeof once | null) =>
      render(
        <SubscriptionsScreen
          view={{ ...view, rows: [{ ...row, corrected, once: paid }] }}
        />,
      );
    expect(shown(once)).toContain(`>${C.justOnce}<`);
    expect(shown(once)).toContain(`>${C.update}<`);
    expect(shown(null)).not.toContain(C.justOnce);
  });
});

describe("SubscriptionForm (Nouvel abonnement)", () => {
  const html = render(
    <SubscriptionForm view={view} target="new" close={() => {}} />,
  );

  it("asks the name on a pick row with the lock's placeholder", () => {
    expect(html).toMatch(/class="obj-pick[^"]*"[^>]*><span>Nom<\/span><input/);
    expect(html).toContain(`placeholder="${C.namePlaceholder}"`);
  });

  it("asks the day on a pick row, 1er to 31", () => {
    expect(html).toMatch(/<span>Jour<\/span><select/);
    expect(html).toContain(">1er</option>");
    expect(html).toContain(">31</option>");
    expect(html).not.toContain(">Le <");
  });

  it("ends with one primary button, the lock's", () => {
    expect(html).toContain(`>${C.addToPlan}<`);
  });
});

// The price sheet's live line (subscriptions.md § Sheets): it says what the
// new price changes, never _Le prix actuel_ for a price that isn't.
describe("SubscriptionForm (Nouveau prix)", () => {
  const row = view.rows.find((r) => r.next && !r.final);
  if (!row) throw new Error("no renewing row");

  it("the same price is the current one", () => {
    expect(priceNote(row, row.line.amount)).toBe(C.currentPrice);
  });

  it("a new price says from when and how much a year", () => {
    expect(plain(priceNote(row, row.line.amount + 100))).toMatch(/^Dès le /);
  });

  it("a new price on a row with no next payment says nothing false", () => {
    const ended = { ...row, next: null };
    expect(priceNote(ended, row.line.amount + 100)).toBe("");
    expect(priceNote(ended, row.line.amount)).toBe(C.currentPrice);
  });

  it("nothing typed: nothing said", () => {
    expect(priceNote(row, 0)).toBe("");
  });
});

describe("SubscriptionForm (a bill already in the plan)", () => {
  it("names its day: _le 1er_, _le 15_", () => {
    expect(plain(inPlanNote({ amount: 1349, dueDay: 15 }))).toBe(
      "Déjà dans ton plan, 13,49 € le 15",
    );
    expect(plain(inPlanNote({ amount: 1349, dueDay: 1 }))).toBe(
      "Déjà dans ton plan, 13,49 € le 1er",
    );
  });

  it("with no due day, says no day rather than _le 1er_", () => {
    expect(plain(inPlanNote({ amount: 1349, dueDay: null }))).toBe(
      "Déjà dans ton plan, 13,49 €",
    );
  });
});

describe("section titles (FY-06)", () => {
  it("take the shared title role, not Plan's stylesheet, which Plan alone loads", () => {
    const source = readFileSync(
      new URL("./subscriptions-screen.tsx", import.meta.url),
      "utf8",
    );
    expect(source).not.toContain("plan-heading");
    expect(source).toContain("<h2 className={HEADING}>");
    expect(source).toContain('HEADING = "text-object-section-title ');
  });
});

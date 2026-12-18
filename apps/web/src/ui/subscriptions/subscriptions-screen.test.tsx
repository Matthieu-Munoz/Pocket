// Abonnements against its lock (WP-05, WP-06, WP-14, RW7): the lock's
// words from SUBSCRIPTIONS_COPY, pick rows in the new sheet, the days as
// _1er_ … _31_, and Plan's list-detail grid.
import {
  SUBSCRIPTIONS_COPY as C,
  type IsoDate,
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
import { SubscriptionForm, SubscriptionsScreen } from "./subscriptions-screen";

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

  it("with none yet, says the lock's one sentence and offers to add one", () => {
    const html = render(
      <SubscriptionsScreen view={{ ...view, rows: [], stopped: [] }} />,
    );
    expect(html).toContain(C.empty);
    expect(html).toContain(`>${C.add}<`);
    expect(html).not.toContain("Aucun abonnement");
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

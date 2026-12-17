// Instalments in Home keep their dialog, Plan has an amount-first pane
// (plan.md § Instalment purchase, § Set-aside; audit P12).
import {
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { InstalmentDialog } from "./instalment-dialog";
import { SetAsideDialog } from "./set-aside-dialog";
import { setAsideFromBill } from "./set-aside-form";

const DEC = "2026-12" as MonthKey;
const plain = (s: string) => s.replace(/[  ]/g, " ");
const footer = (html: string) =>
  plain(/<div data-footer=""[\s\S]*$/.exec(html)?.[0] ?? "");
const body = (html: string) =>
  plain(/^[\s\S]*?<div data-footer=""/.exec(html)?.[0] ?? html);

describe("the set-aside dialog (P12)", () => {
  const ctx = {
    current: DEC,
    groups: exampleWorld.groups,
    accounts: exampleWorld.accounts,
    pots: exampleWorld.pots,
    defaultAccountId: null,
  };
  const yearly = {
    ...(exampleWorld.lines.find((l) => l.name === "Électricité") as Line),
    frequency: "yearly" as const,
    anchorMonth: "2027-03" as MonthKey,
    amount: 60000,
  };
  const html = renderToStaticMarkup(
    <WithLocalStore>
      <SetAsideDialog
        input={monthInputFor(new TestStore(exampleWorld).state, DEC)}
        today={"2026-12-10" as IsoDate}
        initial={setAsideFromBill(yearly, ctx)}
        ctx={ctx}
        onClose={() => {}}
        onSaved={() => {}}
      />
    </WithLocalStore>,
  );

  it("proposes the catch-up for the first payment, before save", () => {
    const text = plain(html.replace(/<[^>]+>/g, ""));
    expect(text).toContain("Mets de côté 150 € par mois");
    expect(text.indexOf("150 € par mois")).toBeLessThan(
      text.indexOf("Ajouter au plan"),
    );
    expect(html).toMatch(/type="submit"[^>]*form="/);
  });

  it("keeps the editable field in the form; the summary isn't a second live region", () => {
    expect(body(html)).toContain(">À mettre de côté<");
    expect(body(html)).not.toMatch(/aria-live="polite"[^>]*><p>Pocket crée/);
  });
});

describe("the instalment dialog (P12)", () => {
  it("pins the strip and the buttons; nothing to preview while the total is empty", () => {
    const html = renderToStaticMarkup(
      <WithLocalStore>
        <InstalmentDialog
          open
          current={DEC}
          groups={exampleWorld.groups}
          accounts={exampleWorld.accounts}
          defaultAccountId={null}
          onClose={() => {}}
          onSaved={() => {}}
        />
      </WithLocalStore>,
    );
    const pinned = footer(html);
    expect(pinned).toContain('aria-live="polite"');
    expect(pinned).toContain(">Enregistrer<");
    expect(body(html)).not.toContain(">Enregistrer<");
  });
});

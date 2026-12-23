// The amount-first panes (plan.md § Instalment purchase, § Set-aside;
// audit P12, WP-11).
import {
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { InstalmentDialog } from "./instalment-dialog";
import { SetAsideDialog } from "./set-aside-dialog";
import { setAsideFromBill } from "./set-aside-form";

const DEC = "2026-12" as MonthKey;
const plain = (s: string) => s.replace(/[  ]/g, " ");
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

// WP-11: one instalment form, the locked pane (_Achat en plusieurs fois_);
// Home's _Tester un achat_ hosts it in its dialog, which holds the title.
describe("the instalment pane (P12, WP-11)", () => {
  const input = monthInputFor(new TestStore(exampleWorld).state, DEC);
  it("previews the account's first and last actual payment months", () => {
    const s = new TestStore(exampleWorld, "2026-12-15" as IsoDate);
    const card = exampleIds.accounts.carteTitresRestaurant;
    s.ok({ type: "account.monthStart", id: card, body: { startDay: 2 } });
    const adjusted = monthInputFor(s.state, DEC);
    const html = plain(
      renderToStaticMarkup(
        <WithLocalStore>
          <InstalmentDialog
            input={adjusted}
            today={"2026-12-15" as IsoDate}
            current={DEC}
            groups={adjusted.groups}
            accounts={adjusted.accounts}
            defaultAccountId={card}
            prefill={{ total: 40000, count: 4, dueDay: 3 }}
            onClose={() => {}}
            onSaved={() => {}}
          />
        </WithLocalStore>,
      ),
    );
    expect(html).toContain("4 paiements de 100 €, de janvier à avril 2027");
  });

  const pane = (hosted: boolean) =>
    plain(
      renderToStaticMarkup(
        <WithLocalStore>
          <InstalmentDialog
            input={input}
            today={"2026-12-10" as IsoDate}
            current={DEC}
            groups={exampleWorld.groups}
            accounts={exampleWorld.accounts}
            defaultAccountId={null}
            prefill={{ total: 60000, count: 3, dueDay: 10 }}
            hosted={hosted}
            onClose={() => {}}
            onSaved={() => {}}
          />
        </WithLocalStore>,
      ),
    );

  it("the amount first, the strip under it, the tray's _Ajouter au plan_", () => {
    const html = pane(false);
    expect(html).toContain(">Achat en plusieurs fois<");
    expect(html.indexOf(">Montant total<")).toBeLessThan(html.indexOf(">Nom<"));
    expect(html).toContain('class="obj-tray');
    expect(html).toContain(">Ajouter au plan<");
    expect(html).not.toContain(">Enregistrer<");
    expect(html).not.toContain("Paiement en plusieurs fois");
  });

  it("hosted in a dialog: the dialog holds the title", () => {
    const html = pane(true);
    expect(html).not.toContain(">Achat en plusieurs fois<");
    expect(html).toContain(">Ajouter au plan<");
  });
});

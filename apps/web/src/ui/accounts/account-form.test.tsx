// _Début du mois_ on the account's dialog (accounts.md § Account form; owner
// round 3, Task U1): a select and its live sentence, not on a loan.
import type { AccountMonthStart, MonthKey } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { readMoneyInput } from "@/ui/system/money-field-logic";
import { SnackbarProvider } from "@/ui/system/snackbar";
import {
  AccountDialog,
  type AccountSheet,
  PotDialog,
  useOptionalAmount,
} from "./dialogs";
import { seedAccountsData } from "./seed-data.testing";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {} }),
  usePathname: () => "/accounts",
}));

const seed = seedAccountsData();
const render = (sheet: AccountSheet, closed = seed.closed) =>
  renderToStaticMarkup(
    <WithLocalStore>
      <SnackbarProvider>
        <AccountDialog
          sheet={sheet}
          data={{ ...seed, closed }}
          onClose={() => {}}
        />
      </SnackbarProvider>
    </WithLocalStore>,
  );
const edit = (id: string, monthStart: AccountMonthStart[] = []) => {
  const account = seed.accounts.find((a) => a.id === id);
  if (!account) throw new Error("no account");
  return { mode: "edit" as const, account: { ...account, monthStart } };
};
const CARD = X.accounts.carteTitresRestaurant;
const DEC = "2026-12" as MonthKey;

// Replay MoneyField's parsed changes, or its refused paste, in one render.
function AmountDraft({
  initial,
  changes,
}: {
  initial: number | null;
  changes: (string | { refused: string })[];
}) {
  const field = useOptionalAmount(initial);
  const [index, setIndex] = useState(0);
  const change = changes[index];
  if (typeof change === "object") {
    field.input.onValueChange(null, "Indique un montant", {
      text: change.refused,
      refused: true,
    });
    setIndex(index + 1);
  } else if (change !== undefined) {
    const parsed = readMoneyInput(change);
    field.input.onValueChange(
      "cents" in parsed ? parsed.cents : null,
      "error" in parsed ? parsed.error : null,
      { text: change, refused: false },
    );
    setIndex(index + 1);
  }
  return (
    <output data-dirty={field.dirty}>{field.error ?? field.input.value}</output>
  );
}

describe("optional loan payments and pot goals", () => {
  function draft(
    initial: number | null,
    ...changes: (string | { refused: string })[]
  ) {
    return renderToStaticMarkup(
      <AmountDraft initial={initial} changes={changes} />,
    );
  }

  it("keeps an unreadable monthly payment dirty, and clears the error after correction", () => {
    expect(draft(null, "abc")).toContain(
      'data-dirty="true">Indique un montant',
    );
    expect(draft(null, "0")).toContain("supérieur à 0");
    expect(draft(null, "12,345", "12,34")).toContain('data-dirty="true">1234');
  });

  it("distinguishes a malformed target from clearing it on purpose", () => {
    expect(draft(1000, "12,345")).toContain("Deux chiffres après la virgule");
    expect(draft(1000, "12,345", "")).toContain('data-dirty="true"></output>');
    expect(draft(null, "abc", "")).toContain('data-dirty="false"></output>');
  });

  it("an optional amount a refused paste holds back is not one left out", () => {
    expect(draft(1000, { refused: "10" })).toContain("Indique un montant");
    expect(draft(null, { refused: "" })).toContain("Indique un montant");
    expect(draft(null, { refused: "" }, "")).toContain("></output>");
  });
});

describe("the account dialog's Début du mois", () => {
  it("a new account: Comme le budget, the 31 days, the month as it is", () => {
    const html = render({ mode: "new", loan: false });
    expect(html).toContain(">Début du mois<");
    expect(html).toMatch(
      /<option value="budget" selected="">Comme le budget<\/option><option value="1">Le 1er du mois<\/option><option value="2">Le 2<\/option>/,
    );
    expect(html).toContain("Le 31</option>");
    expect(html).toContain("Décembre va du 5 décembre au 4 janvier.");
  });

  it("an account on the 2nd: its choice and its own dates, in a live region", () => {
    const html = render(edit(CARD, [{ fromMonth: DEC, startDay: 2 }]));
    expect(html).toContain('<option value="2" selected="">Le 2</option>');
    expect(html).toMatch(
      /aria-live="polite"[^>]*>(<[^>]+>)*Décembre va du 2 décembre au 1er janvier\./,
    );
  });

  it("no such field on a loan, new or edited", () => {
    const loan = seed.accounts.find((a) => a.kind === "loan");
    expect(render({ mode: "new", loan: true })).not.toContain("Début du mois");
    expect(render(edit(loan?.id ?? ""))).not.toContain("Début du mois");
  });
});

describe("creating a pot", () => {
  const renderPot = (
    data = seed,
    sheet: Parameters<typeof PotDialog>[0]["sheet"] = { pot: null },
  ) =>
    renderToStaticMarkup(
      <WithLocalStore>
        <SnackbarProvider>
          <PotDialog data={data} sheet={sheet} onClose={vi.fn()} />
        </SnackbarProvider>
      </WithLocalStore>,
    );

  it("starts without a pot write, on an explicit savings account form", () => {
    const accounts = seed.accounts.filter((a) => a.kind !== "savings");
    const html = renderPot({ ...seed, accounts, pots: [] });
    expect(html).toContain("Ajouter un compte");
    expect(html).toContain(
      '<option value="savings" selected="">Compte épargne</option>',
    );
    expect(html).toContain('value="Compte épargne"');
    expect(html).toContain("Solde aujourd’hui");
    expect(html).toContain("Début du mois");
    expect(html).toContain("Enregistrer");
    expect(html).toContain("Annuler");
    expect(html).not.toContain("Objectif");
  });

  it("does not mistake an archived savings account for a place to put money", () => {
    const accounts = seed.accounts.map((a) =>
      a.kind === "savings"
        ? { ...a, archivedAt: "2026-12-01T10:00:00.000Z" }
        : a,
    );
    const html = renderPot({ ...seed, accounts });
    expect(html).toContain('value="Compte épargne"');
    expect(html).not.toContain("Objectif");
  });

  it("still opens on the pot itself when savings exist and picks the requested parent", () => {
    const accounts = seed.accounts.map((a) =>
      a.id === CARD ? { ...a, kind: "savings" as const } : a,
    );
    const html = renderPot(
      { ...seed, accounts },
      { pot: null, accountId: CARD },
    );
    expect(html).toContain("Créer une poche");
    expect(html).toContain("Objectif");
    expect(html).toContain(`<option value="${CARD}" selected="">`);
    expect(html).not.toContain("Début du mois");
  });

  it("does not silently replace a requested parent that is no longer available", () => {
    const accounts = seed.accounts.map((a) =>
      a.id === CARD
        ? {
            ...a,
            kind: "savings" as const,
            archivedAt: "2026-12-01T10:00:00.000Z",
          }
        : a,
    );
    const html = renderPot(
      { ...seed, accounts },
      { pot: null, accountId: CARD },
    );
    expect(html).toContain("Dans le compte");
    expect(html).toContain("Ce compte n’existe plus");
  });

  it("leaves an existing pot on its edit form, including if its parent is missing", () => {
    const pot = seed.pots[0];
    if (!pot) throw new Error("Missing pot fixture");
    const html = renderPot({ ...seed, accounts: [] }, { pot });
    expect(html).toContain("Modifier la poche");
    expect(html).toContain("Objectif");
    expect(html).not.toContain("Ajouter un compte");
  });
});

describe("editing what an account is", () => {
  const TYPE = /<option value="savings"[^>]*>Compte épargne<\/option>/;
  it("puts an account's type right, never a loan's (AC-73)", () => {
    const html = render(edit(CARD));
    expect(html).toContain(
      '<option value="mealVoucher" selected="">Carte titres-restaurant</option>',
    );
    expect(html).toMatch(TYPE);
    expect(render(edit(X.accounts.pretAuto))).not.toMatch(TYPE);
  });
  it("says why the default account can't be turned off (AC-77)", () => {
    const why = "C’est ton compte par défaut.";
    expect(render(edit(X.accounts.compteCourant))).toContain(why);
    expect(render(edit(CARD))).not.toContain(why);
  });
  it("asks a loan for its payment only while it has none (AC-31)", () => {
    expect(render(edit(X.accounts.pretAuto))).not.toContain("Mensualité");
    const html = renderToStaticMarkup(
      <WithLocalStore>
        <SnackbarProvider>
          <AccountDialog
            sheet={edit(X.accounts.pretAuto)}
            data={{ ...seed, lines: [] }}
            onClose={() => {}}
          />
        </SnackbarProvider>
      </WithLocalStore>,
    );
    for (const label of ["Mensualité", "Prélevé le", "Jusqu’à"])
      expect(html).toContain(label);
  });
});

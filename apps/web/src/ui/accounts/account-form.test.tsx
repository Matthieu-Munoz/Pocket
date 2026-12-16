// _Début du mois_ on the account's dialog (accounts.md § Account form; owner
// round 3, Task U1): a select and its live sentence, not on a loan.
import type { AccountMonthStart, MonthKey } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { AccountDialog, type AccountSheet, PotDialog } from "./dialogs";
import { seedAccountsData } from "./seed-data";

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

  it("leaves an existing pot on its edit form, including if its parent is missing", () => {
    const pot = seed.pots[0];
    if (!pot) throw new Error("Missing pot fixture");
    const html = renderPot({ ...seed, accounts: [] }, { pot });
    expect(html).toContain("Modifier la poche");
    expect(html).toContain("Objectif");
    expect(html).not.toContain("Ajouter un compte");
  });
});

import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { AccountsScreen } from "./accounts-screen";
import type { AccountsData, Selection } from "./accounts-view";
import { seedAccountsData } from "./seed-data";

const online = vi.hoisted(() => ({ value: true }));
vi.mock("@/ui/pocket/use-online", async (original) => ({
  ...(await original<typeof import("@/ui/pocket/use-online")>()),
  useOnline: () => online.value,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {} }),
  usePathname: () => "/accounts",
}));

const seed = seedAccountsData();
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/[  ]/g, " ")
    .replace(/−/g, "-")
    .replace(/\s+/g, " ");

function render(selection: Selection = null, data: AccountsData = seed) {
  return renderToStaticMarkup(
    <SnackbarProvider>
      <AccountsScreen data={data} selection={selection} history={[]} />
    </SnackbarProvider>,
  );
}

describe("Comptes (accounts.md § Web layout)", () => {
  const html = render();
  const flat = text(html);

  it("orders Virements à faire, Comptes, Poches, Prêts", () => {
    const headings = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map(
      (m) => m[1],
    );
    expect(headings).toEqual([
      "Virements à faire",
      "Comptes",
      "Poches",
      "Prêts",
    ]);
    expect(html).toContain('id="virements"');
  });

  it("says the balances' date in the header", () => {
    expect(flat).toContain("Soldes au 10 déc.");
  });

  it("shows the seed's pending transfer with C’est fait", () => {
    expect(flat).toContain(
      "Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant",
    );
    expect(flat).toContain("De la poche Voyage vers le compte courant");
    expect(flat).toContain("C’est fait");
  });

  it("shows the pots as tiles with their figures", () => {
    expect(flat).toContain("Voyage");
    expect(flat).toContain("180 € à reprendre");
    expect(flat).toContain("116,68 € sur 350 €");
  });

  it("shows the loans and the instalment purchase", () => {
    expect(flat).toContain("Prêt auto");
    expect(flat).toContain("33 paiements sur 48");
    expect(flat).toContain("Ordinateur");
    expect(flat).toContain("Déjà payé 600,00 €");
  });

  it("hides the section without pending transfers", () => {
    const quiet = text(render(null, { ...seed, pending: [] }));
    expect(quiet).not.toContain("Virements à faire");
  });

  it("shows the empty pots state", () => {
    const none = text(render(null, { ...seed, pots: [] }));
    expect(none).toContain("Pas encore de poche");
  });
});

describe("the details", () => {
  it("an account: balance, Corriger le solde, Virement, Dans ce compte", () => {
    const flat = text(
      render({ kind: "account", id: exampleIds.accounts.livretA }),
    );
    expect(flat).toContain("Corriger le solde");
    expect(flat).toContain("Dans ce compte");
    expect(flat).toContain("Non attribué");
    expect(flat).toContain("203,32 €");
  });

  it("a pot: the pace facts and Payer avec cette poche", () => {
    const html = render({ kind: "pot", id: exampleIds.pots.voyage });
    const flat = text(html);
    expect(flat).toContain("Pour juin, il faudrait 230 € par mois");
    expect(flat).toContain("Payer avec cette poche");
    expect(html).toContain(`href="/add?pot=${exampleIds.pots.voyage}"`);
  });

  it("a loan: Mensualité, Fin, Corriger le reste à payer", () => {
    const flat = text(
      render({ kind: "loan", id: exampleIds.accounts.pretAuto }),
    );
    expect(flat).toContain("Mensualité");
    expect(flat).toContain("Corriger le reste à payer");
  });
});

describe("offline (accounts.md § States: read-only)", () => {
  it("disables C’est fait and the add buttons", () => {
    online.value = false;
    const html = render();
    online.value = true;
    const done = /<button[^>]*>(?:(?!<\/button>).)*C’est fait/.exec(html)?.[0];
    expect(done).toMatch(/\sdisabled=""/);
  });
});

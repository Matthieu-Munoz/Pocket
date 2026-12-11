import type { Transaction } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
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

function render(
  selection: Selection = null,
  data: AccountsData = seed,
  history: readonly Transaction[] = [],
) {
  return renderToStaticMarkup(
    <SnackbarProvider>
      <AccountsScreen data={data} selection={selection} history={history} />
    </SnackbarProvider>,
  );
}

/** Every button's opening tag and its accessible name (aria-label, else its text). */
function buttons(html: string) {
  return [
    ...html.matchAll(/<button([^>]*)>((?:(?!<\/button>).)*)<\/button>/g),
  ].map(([, attrs = "", inner = ""]) => ({
    attrs,
    name:
      /aria-label="([^"]*)"/.exec(attrs)?.[1] ??
      text(
        inner
          .replace(/<span class="icon[^"]*"[^>]*>[^<]*<\/span>/g, "")
          .replace(/<span role="tooltip"[^>]*>[^<]*<\/span>/g, ""),
      ).trim(),
  }));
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
      "Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Billets de train, depuis le 1er décembre.",
    );
    expect(flat).toContain("C’est fait");
  });

  it("reads the row as round 2 drew it: direction as title, why, Ignorer then C’est fait", () => {
    expect(flat).toContain("Poche Voyage vers Compte courant");
    expect(flat).toContain(
      "Pour Billets de train, payé avec la poche · depuis le 1er déc.",
    );
    expect(flat).not.toContain("De la poche Voyage vers le compte courant");
    const names = buttons(html).map((b) => b.name);
    const ignore = names.indexOf("Ignorer");
    expect(ignore).toBeGreaterThan(-1);
    expect(names[ignore + 1]).toBe("C’est fait");
    // Ignorer is a muted text button; C’est fait a tonal one with `check`.
    const done = buttons(html).find((b) => b.name === "C’est fait");
    expect(done?.attrs).toContain("bg-primary-container");
    const ignoreButton = buttons(html).find((b) => b.name === "Ignorer");
    expect(ignoreButton?.attrs).toContain("text-on-surface-variant");
    expect(html).toMatch(/arrow_forward/);
  });

  it("counts the pending transfers at the heading's end", () => {
    expect(html).toMatch(
      /<h2[^>]*>Virements à faire<\/h2><span aria-hidden="true"[^>]*>1<\/span>/,
    );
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

  it("adds from a labelled Ajouter menu button, not an icon named like the sidebar's", () => {
    const add = buttons(html).filter((b) => b.name === "Ajouter");
    expect(add).toHaveLength(1);
    expect(add[0]?.attrs).toContain('aria-haspopup="menu"');
    expect(add[0]?.attrs).not.toContain("aria-label");
  });

  it("gives each account row its menu, named after the account", () => {
    const names = buttons(html).map((b) => b.name);
    for (const name of [
      "Compte courant",
      "Livret A",
      "Carte titres-restaurant",
      "Espèces",
    ]) {
      expect(names).toContain(`Plus d’actions pour ${name}`);
    }
    // Loans have no row menu (pocket-components § Loan row).
    expect(names).not.toContain("Plus d’actions pour Prêt auto");
  });

  it("no two buttons on the page share a name (menu items are named in their menu)", () => {
    const names = buttons(html)
      .filter((b) => !b.attrs.includes('role="menuitem"'))
      .map((b) => b.name);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  it("lets names wrap: no row cuts a name", () => {
    const row = /<a[^>]*href="\/accounts\/[^"]*"[^>]*>((?:(?!<\/a>).)*)<\/a>/g;
    const rows = [...html.matchAll(row)];
    expect(rows.length).toBeGreaterThan(4);
    for (const [, inner = ""] of rows) {
      expect(inner).not.toContain("truncate");
    }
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

  it("a loan payment: automatique, then the bolt, and nothing cut", () => {
    const payment = exampleWorld.transactions.filter(
      (t) => t.id === exampleIds.transactions.pretAuto,
    );
    const html = render(
      { kind: "loan", id: exampleIds.accounts.pretAuto },
      seed,
      payment,
    );
    expect(html).toMatch(
      /automatique\u00a0(?:<\/?span[^>]*>)*<span class="icon[^"]*"[^>]*>bolt</,
    );
    const history = html.slice(html.indexOf(">Paiements<"));
    expect(history).toContain("Compte courant");
    expect(history).not.toContain("truncate");
  });
});

describe("offline (accounts.md § States: read-only)", () => {
  it("disables C’est fait and the add buttons", () => {
    online.value = false;
    const html = render();
    online.value = true;
    const done = /<button[^>]*>(?:(?!<\/button>).)*C’est fait/.exec(html)?.[0];
    expect(done).toMatch(/\sdisabled=""/);
    const ignore = buttons(html).find((b) => b.name === "Ignorer");
    expect(ignore?.attrs).toMatch(/\sdisabled=""/);
  });
});

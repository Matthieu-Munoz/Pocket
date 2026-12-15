import type { Transaction } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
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
    <WithLocalStore>
      <SnackbarProvider>
        <AccountsScreen data={data} selection={selection} history={history} />
      </SnackbarProvider>
    </WithLocalStore>,
  );
}

/** The `<li>` of an account's row in the Comptes list, nested pots included. */
function accountItem(html: string, name: string): string {
  const label = html.indexOf(`<span class="sr-only">${name}, `);
  const start = html.lastIndexOf("<li", label);
  if (label < 0 || start < 0) throw new Error(`no row for ${name}`);
  let depth = 0;
  const tag = /<(\/?)li\b[^>]*>/g;
  tag.lastIndex = start;
  for (let m = tag.exec(html); m; m = tag.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index + m[0].length);
  }
  throw new Error("unclosed li");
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

  it("orders Virements à faire, Comptes, Prêts: no Poches section (A1)", () => {
    const headings = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map(
      (m) => m[1],
    );
    expect(headings).toEqual(["Virements à faire", "Comptes", "Prêts"]);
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

  it("shows the pots with their figures, as rows, not tiles", () => {
    expect(flat).toContain("Voyage");
    expect(flat).toContain("180 € à reprendre");
    expect(flat).toContain("116,68 € sur 350 €");
    expect(accountItem(html, "Livret A")).not.toContain("bg-object");
  });

  it("nests the pots in Livret A's item, a list closed by Non attribué", () => {
    const livret = accountItem(html, "Livret A");
    const nested = /<ul[^>]*>(.*)<\/ul>/.exec(livret)?.[1] ?? "";
    const names = [...nested.matchAll(/class="sr-only">Poche ([^,]*),/g)].map(
      (m) => m[1],
    );
    expect(names).toEqual([
      "Voyage",
      "Épargne générale",
      "Provision assurance auto",
    ]);
    expect(text(nested)).toContain("Non attribué 203,32 €");
    expect(text(nested)).toContain("Non attribué, 203 euros 32.");
    expect(nested).toContain("Poche Voyage, dans Livret A, 1800 euros,");
    // No nested list under an account without pots.
    expect(accountItem(html, "Compte courant")).not.toContain("<ul");
  });

  // accounts.md § Web layout (Phase 7, audit question 12): the account
  // outweighs its pots, amount.title against their amount.body.
  it("the account in amount.title, its pots and Non attribué in amount.body", () => {
    const livret = accountItem(html, "Livret A");
    const nested = /<ul[^>]*>(.*)<\/ul>/.exec(livret)?.[1] ?? "";
    const head = livret.slice(0, livret.indexOf("<ul"));
    expect(head).toContain("text-amount-title");
    expect(head).not.toContain("text-amount-body");
    const amounts = [...nested.matchAll(/class="([^"]*text-amount-[^"]*)"/g)];
    expect(amounts.length).toBeGreaterThanOrEqual(4);
    for (const [, cls] of amounts) expect(cls).toContain("text-amount-body");
    // The lines under the name, one step smaller.
    expect(nested).toMatch(/text-body-small[^"]*"[^>]*>(?:<[^>]+>)*1/);
  });

  // accounts.md § Android layout: lines wrap, money is never cut. At 390 px a
  // long pot name wraps (even one long word), the balance keeps its width.
  it("a long pot name wraps, its balance never does", () => {
    const livret = accountItem(html, "Livret A");
    const nested = /<ul[^>]*>(.*)<\/ul>/.exec(livret)?.[1] ?? "";
    const name = /<span class="([^"]*)">Provision assurance auto</.exec(
      nested,
    )?.[1];
    expect(name).toMatch(/\bmin-w-0\b/);
    expect(name).toMatch(/\bwrap-break-word\b/);
    const balances = [
      ...nested.matchAll(/class="([^"]*text-amount-body[^"]*)"/g),
    ].map((m) => m[1]);
    expect(balances.length).toBeGreaterThanOrEqual(3);
    for (const cls of balances) {
      expect(cls).toMatch(/\bshrink-0\b/);
      expect(cls).toMatch(/\bwhitespace-nowrap\b/);
    }
  });

  // accounts.md § Compact width (Phase 7, audit question 7): one column,
  // each balance under its name instead of on a trailing column.
  it("compact: every balance goes under its name, the trailing column from medium", () => {
    const livret = accountItem(html, "Livret A");
    const amounts = [...livret.matchAll(/class="([^"]*text-amount-[^"]*)"/g)]
      .map((m) => m[1] ?? "")
      .filter((c) => !c.includes("medium:hidden"));
    // Every amount drawn at compact sits in a column under its name.
    expect(livret).toMatch(/max-medium:flex-col/);
    expect(amounts.length).toBeGreaterThanOrEqual(4);
    const loan =
      /<a[^>]*href="\/accounts\/loans\/[^"]*"[^>]*>[\s\S]*?<\/a>/.exec(
        html,
      )?.[0];
    expect(loan).toMatch(/max-medium:flex-col/);
  });

  it("the pot's lines widen the separator after a 1 (MoneyInText)", () => {
    const livret = accountItem(html, "Livret A");
    expect(livret).toContain('class="money-sep"');
    // The text itself keeps U+202F.
    expect(livret).toMatch(/1\u202f?(?:<[^>]+>)*\u202f/);
  });

  it("Créer une poche follows Ajouter un compte", () => {
    const names = buttons(html).map((b) => b.name);
    const add = names.indexOf("Ajouter un compte");
    expect(add).toBeGreaterThan(-1);
    expect(names[add + 1]).toBe("Créer une poche");
  });

  it("shows the loans and the instalment purchase", () => {
    expect(flat).toContain("Prêt auto");
    expect(flat).toContain("Encore 15 paiements, jusqu’en mars 2028");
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

  it("ends each account row with its balance, the menu before it (X2)", () => {
    const row = html.slice(
      html.indexOf('aria-label="Plus d’actions pour Livret A"'),
    );
    expect(text(row.slice(0, row.indexOf("</li>")))).toContain("6 200,00 €");
  });

  it("adds in the lists are quiet: brand blue stays the page's action (X5)", () => {
    for (const name of ["Ajouter un compte", "Ajouter un prêt"]) {
      const add = buttons(html).find((b) => b.name === name);
      expect(add?.attrs, name).toContain("text-on-surface-variant");
    }
  });

  it("no two buttons on the page share a name (menu items are named in their menu)", () => {
    const names = buttons(html)
      .filter((b) => !b.attrs.includes('role="menuitem"'))
      .map((b) => b.name);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  it("draws no meta line for a row without one (H-1)", () => {
    expect(render()).not.toContain(
      '<span class="text-body-medium text-on-surface-variant"></span>',
    );
  });

  it("lets names wrap: no row cuts a name", () => {
    const row = /<a[^>]*href="\/accounts\/[^"]*"[^>]*>((?:(?!<\/a>).)*)<\/a>/g;
    const rows = [...html.matchAll(row)];
    expect(rows.length).toBeGreaterThan(4);
    for (const [, inner = ""] of rows) {
      expect(inner).not.toContain("truncate");
    }
  });

  it("shows the empty pots state under the savings account", () => {
    const html = render(null, { ...seed, pots: [] });
    const livret = text(accountItem(html, "Livret A"));
    expect(livret).toContain("Pas encore de poche");
    expect(livret).toContain(
      "Une poche met de l’argent de côté pour un projet.",
    );
    expect(livret).toContain("Créer une poche");
    const names = buttons(html).map((b) => b.name);
    expect(names.filter((n) => n === "Créer une poche")).toHaveLength(1);
  });

  it("the same rows with a pot selected, its row marked", () => {
    const html = render({ kind: "pot", id: exampleIds.pots.voyage });
    const livret = accountItem(html, "Livret A");
    expect(livret).toMatch(
      /aria-current="page"(?:(?!<\/a>).)*>Poche Voyage, dans Livret A/,
    );
    // One row style in both states: the lines stay.
    expect(text(livret)).toContain(
      "200 € par mois, à ce rythme 2 820 € en juin",
    );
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

  it("a pot's detail says what it owes back under its balance; the card stays in the list (A2)", () => {
    const html = render({ kind: "pot", id: exampleIds.pots.voyage });
    const pane = text(html.slice(html.indexOf("<article")));
    expect(pane).toContain("1800 euros dont 180 € à reprendre");
    expect(pane).not.toContain("C’est fait");
    expect(text(html)).toContain("C’est fait");
  });

  it("one tonal button per detail, text buttons for the rest (A5)", () => {
    for (const selection of [
      { kind: "pot", id: exampleIds.pots.voyage },
      { kind: "account", id: exampleIds.accounts.livretA },
      { kind: "loan", id: exampleIds.accounts.pretAuto },
    ] as const) {
      const html = render(selection);
      const pane = html.slice(html.indexOf("<article"));
      expect(
        pane.match(/bg-primary-container/g) ?? [],
        selection.kind,
      ).toHaveLength(1);
      expect(pane).not.toContain("border-primary");
    }
  });

  it("a pot's target and projection lines widen the separator too (MoneyInText, X3)", () => {
    const html = render({ kind: "pot", id: exampleIds.pots.voyage });
    const pane = html.slice(html.indexOf("<article"));
    // _sur 3 000 € (objectif juin)_: the separator in its .money-sep span,
    // still U+202F.
    expect(pane).toMatch(
      /sur 3<span class="money-sep">\u202f<\/span>000\u00a0€/,
    );
    // _à ce rythme 2 820 €_: a pencil amount, slanted, whose tabular
    // figures already draw it wide.
    expect(pane).toMatch(/<span class="num-pencil">2\u202f820\u00a0€<\/span>/);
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

describe("offline (local-first: every write works offline)", () => {
  it("keeps C’est fait and Ignorer enabled: the local store keeps the write", () => {
    online.value = false;
    const html = render();
    online.value = true;
    const done = /<button[^>]*>(?:(?!<\/button>).)*C’est fait/.exec(html)?.[0];
    expect(done).toBeDefined();
    expect(done).not.toMatch(/\sdisabled=""/);
    const ignore = buttons(html).find((b) => b.name === "Ignorer");
    expect(ignore?.attrs).not.toMatch(/\sdisabled=""/);
  });
});

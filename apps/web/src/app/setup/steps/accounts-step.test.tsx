// Step 2's list (setup.md § Step 2; audit S7, S8).
import type { AccountWithBalance, Cents } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccountList } from "./accounts-step";

const accounts = exampleWorld.accounts.map((a) => ({
  ...a,
  balance: 148235 as Cents,
})) as AccountWithBalance[];
const html = renderToStaticMarkup(
  <AccountList
    accounts={accounts}
    defaultAccountId={exampleIds.accounts.compteCourant}
    onEdit={() => {}}
  />,
);
const metaOf = (name: string) =>
  new RegExp(
    `>${name}</span><span class="text-body-medium text-on-surface-variant">([^<]*)<`,
  ).exec(html)?.[1];

describe("step 2's accounts", () => {
  it("lists the loans under their own Prêts heading, after the accounts (S7)", () => {
    const heading = html.indexOf(">Prêts</h2>");
    expect(heading).toBeGreaterThan(html.indexOf(">Livret A<"));
    expect(html.indexOf(">Prêt auto<")).toBeGreaterThan(heading);
    expect(metaOf("Prêt auto")).toBe("Reste à payer");
  });

  it("has no Prêts heading without a loan", () => {
    const none = renderToStaticMarkup(
      <AccountList
        accounts={accounts.filter((a) => a.kind !== "loan")}
        defaultAccountId={null}
        onEdit={() => {}}
      />,
    );
    expect(none).not.toContain("Prêts");
  });

  it("never repeats the name in the meta (S8)", () => {
    expect(metaOf("Compte courant")).toBe("par défaut");
    expect(metaOf("Livret A")).toBe("Compte épargne");
    expect(metaOf("Espèces")).toBeUndefined();
    expect(metaOf("Carte titres-restaurant")).toBeUndefined();
  });

  it("the whole row opens the sheet, as the pots and the lines (SY-37)", () => {
    const row =
      /<button[^>]*aria-haspopup="dialog"[^>]*>(?:(?!<\/button>).)*Livret A/;
    expect(html).toMatch(row);
    expect(html).toContain('aria-label="Modifier le solde de Livret A"');
  });
});

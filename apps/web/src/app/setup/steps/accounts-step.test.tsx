// Step 2's list (setup.md § Step 2; audit S7, S8).
import {
  type AccountWithBalance,
  type Cents,
  type IsoDate,
  newId,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { accountRows, newDraft, startingDraft } from "../account-drafts";
import { AccountList } from "./accounts-step";

const TODAY = "2026-12-10" as IsoDate;
const accounts = exampleWorld.accounts.map((a) => ({
  ...a,
  balance: 148235 as Cents,
})) as AccountWithBalance[];
const list = (
  stored: AccountWithBalance[],
  draft = startingDraft(stored, newDraft("current")),
) =>
  renderToStaticMarkup(
    <AccountList
      rows={accountRows(stored, draft, TODAY)}
      loans={stored.filter((a) => a.kind === "loan")}
      defaultId={exampleIds.accounts.compteCourant}
      onOpen={() => {}}
      onBalance={() => {}}
    />,
  );
const html = list(accounts);
const metaOf = (name: string, of = html) =>
  new RegExp(
    `>${name}</span><span class="[^"]*text-pencil[^"]*">([^<]*)<`,
  ).exec(of)?.[1];

describe("step 2's accounts", () => {
  it("each has its balance in a field named after it", () => {
    expect(html).toMatch(/<label[^>]*>Livret A<\/label>/);
    expect(html).toContain('value="1 482,35"'.replace(" ", "\u202f"));
  });

  it("the name opens the account's sheet", () => {
    expect(html).toMatch(
      /<button[^>]*aria-haspopup="dialog"[^>]*>(?:(?!<\/button>).)*Livret A/,
    );
  });

  it("lists the loans under their own Prêts heading, after the accounts (S7)", () => {
    const heading = html.indexOf(">Prêts</h2>");
    expect(heading).toBeGreaterThan(html.indexOf(">Livret A<"));
    expect(html.indexOf(">Prêt auto<")).toBeGreaterThan(heading);
    expect(metaOf("Prêt auto")).toBe("Reste à payer");
    expect(list(accounts.filter((a) => a.kind !== "loan"))).not.toContain(
      "Prêts",
    );
  });

  it("never repeats the name in the meta (S8)", () => {
    expect(metaOf("Compte courant")).toBeUndefined();
    const two = accounts.flatMap((a) =>
      a.kind === "current" ? [a, { ...a, id: newId(), name: "Joint" }] : a,
    );
    expect(metaOf("Compte courant", list(two))).toBe("par défaut");
    expect(metaOf("Livret A")).toBe("Compte épargne");
    expect(metaOf("Espèces")).toBeUndefined();
  });

  it("a first visit: Compte courant alone, empty, with nothing to say of it", () => {
    const blank = { ...newDraft("current"), id: newId() };
    const first = list([], startingDraft([], blank));
    expect(first.match(/<li/g)).toHaveLength(1);
    expect(metaOf("Compte courant", first)).toBeUndefined();
    expect(first).toContain('placeholder="0"');
    expect(first).toContain('value=""');
  });
});

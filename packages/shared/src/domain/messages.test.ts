// Every message a shared schema can produce is French copy (content-copy-09,
// phase2-and-plan-20, R35): the explicit ones per rule, and a French
// fallback (_La requête est invalide._) for any check without its own.
import { describe, expect, it } from "vitest";
import * as api from "../api";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import * as domain from "./index";
import { SCHEMA_MESSAGES, schemaMessages } from "./messages";

const first = (r: { error?: { issues: { message: string }[] } }) =>
  r.error?.issues[0]?.message;

const account = () => ({ ...W.accounts[0] });
const pot = () => ({ ...W.pots[0] });
const group = () => ({ ...W.groups[0] });
const salaire = () => {
  const t = W.transactions.find((x) => x.lineId === X.lines.salaire);
  if (!t) throw new Error("no salary");
  return { ...t };
};

describe("French messages per rule (09-content § Errors, R14, R35)", () => {
  it("names each entity in its missing-name message", () => {
    expect(
      first(domain.accountSchema.safeParse({ ...account(), name: " " })),
    ).toBe("Donne un nom à ce compte");
    expect(first(domain.groupSchema.safeParse({ ...group(), name: "" }))).toBe(
      "Donne un nom à ce groupe",
    );
    expect(first(domain.potSchema.safeParse({ ...pot(), name: "" }))).toBe(
      "Donne un nom à cette poche",
    );
    expect(
      first(
        domain.groupCreateSchema.safeParse({
          name: "",
          icon: "cottage",
          color: "ardoise",
        }),
      ),
    ).toBe("Donne un nom à ce groupe");
  });

  it("says a pot can't start below zero", () => {
    expect(
      first(domain.potSchema.safeParse({ ...pot(), startingBalance: -1 })),
    ).toBe("Le montant ne peut pas être négatif");
  });

  it("caps descriptions at 200 characters and tags at 60", () => {
    expect(
      first(
        domain.transactionSchema.safeParse({
          ...salaire(),
          description: "a".repeat(201),
        }),
      ),
    ).toBe("200 caractères au maximum");
    expect(
      first(
        domain.transactionSchema.safeParse({
          ...salaire(),
          tags: ["a".repeat(61)],
        }),
      ),
    ).toBe("60 caractères au maximum");
  });

  it("an adjustment of 0 and a transfer without a destination", () => {
    expect(
      first(
        domain.transactionUpsertSchema.safeParse({
          ...salaire(),
          clientOpId: undefined,
          type: "adjustment",
          lineId: null,
          amount: 0,
        }),
      ),
    ).toBe("Le montant ne peut pas être 0");
    expect(
      first(
        domain.transactionUpsertSchema.safeParse({
          ...salaire(),
          clientOpId: undefined,
          type: "transfer",
          lineId: null,
        }),
      ),
    ).toBe("Choisis le compte de destination");
    expect(
      first(
        domain.transactionUpsertSchema.safeParse({
          ...salaire(),
          clientOpId: undefined,
          type: "transfer",
          lineId: null,
          toAccountId: salaire().accountId,
        }),
      ),
    ).toBe("Choisis deux comptes différents");
  });

  it("falls back to La requête est invalide. for a check with no copy of its own", () => {
    expect(
      first(domain.accountSchema.safeParse({ ...account(), id: "nope" })),
    ).toBe("La requête est invalide.");
    expect(
      first(domain.accountSchema.safeParse({ ...account(), kind: "crypto" })),
    ).toBe("La requête est invalide.");
    expect(first(api.queryIntSchema.safeParse("douze"))).toBe(
      "La requête est invalide.",
    );
    expect(first(domain.monthKeySchema.safeParse("2026-13"))).toBe(
      "La requête est invalide.",
    );
  });

  it("says a calendar date that doesn't exist is invalid", () => {
    expect(first(domain.isoDateSchema.safeParse("2026-02-30"))).toBe(
      "Date invalide",
    );
  });
});

/** Junk for every field of an object schema, and junk wholes. */
function junkInputs(shape: Record<string, unknown> | undefined): unknown[] {
  const wholes: unknown[] = [null, 12, "x", [], {}];
  if (!shape) return wholes;
  const values = ["", " ", -1, 0, 1.5, "a".repeat(300), null, [""], {}, true];
  const out = [...wholes];
  for (const key of Object.keys(shape))
    for (const v of values) out.push({ [key]: v });
  return out;
}

type AnySchema = {
  safeParse: (v: unknown) => {
    success: boolean;
    error?: { issues: { message: string }[] };
  };
  shape?: Record<string, unknown>;
};

const isSchema = (v: unknown): v is AnySchema =>
  typeof v === "object" &&
  v !== null &&
  "safeParse" in v &&
  typeof (v as AnySchema).safeParse === "function";

describe("every shared schema speaks French copy", () => {
  const allowed = new Set(schemaMessages());
  const schemas: [string, AnySchema][] = [];
  for (const [name, value] of Object.entries({ ...domain, ...api }) as [
    string,
    unknown,
  ][])
    if (name.endsWith("Schema") && isSchema(value)) schemas.push([name, value]);

  it("finds the schemas", () => {
    expect(schemas.length).toBeGreaterThan(40);
  });

  it.each(schemas)("%s", (_name, schema) => {
    const messages = new Set<string>();
    for (const input of junkInputs(schema.shape))
      for (const issue of schema.safeParse(input).error?.issues ?? [])
        messages.add(issue.message);
    for (const message of messages) expect(allowed).toContain(message);
  });

  it("lists its copy once", () => {
    expect(SCHEMA_MESSAGES.invalidRequest).toBe("La requête est invalide.");
    expect(schemaMessages()).toContain("Donne un nom à cette ligne");
  });
});

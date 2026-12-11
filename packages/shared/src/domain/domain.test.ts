// One test per validation rule from the spec, plus the example world parsing
// through every entity schema.
import { describe, expect, it } from "vitest";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { accountSchema } from "./accounts";
import { centsSchema, MAX_CENTS, positiveCentsSchema } from "./common";
import { groupSchema } from "./groups";
import { lineCreateSchema, lineOverrideSchema, lineSchema } from "./lines";
import { carriedEntrySchema, monthCloseSchema } from "./months";
import { potSchema } from "./pots";
import { monthStartRuleSchema, settingsSchema } from "./settings";
import {
  tagSchema,
  transactionSchema,
  transactionUpsertSchema,
} from "./transactions";
import { pendingTransferSchema } from "./transfers";

const loyer = () => {
  const line = W.lines.find((l) => l.id === X.lines.loyer);
  if (!line) throw new Error("no Loyer");
  return { ...line };
};
const paths = (r: {
  success: boolean;
  error?: { issues: { path: PropertyKey[] }[] };
}) => r.error?.issues.map((i) => i.path) ?? [];

describe("the example world parses through every entity schema", () => {
  it.each([
    ["accounts", accountSchema, W.accounts],
    ["pots", potSchema, W.pots],
    ["groups", groupSchema, W.groups],
    ["lines", lineSchema, W.lines],
    ["overrides", lineOverrideSchema, W.overrides],
    ["transactions", transactionSchema, W.transactions],
    ["tags", tagSchema, W.tags],
    ["pendingTransfers", pendingTransferSchema, W.pendingTransfers],
    ["carried", carriedEntrySchema, W.carried],
    ["closes", monthCloseSchema, W.closes],
    ["rules", monthStartRuleSchema, W.rules],
    ["settings", settingsSchema, [W.settings]],
  ] as const)("%s", (_name, schema, rows) => {
    for (const row of rows)
      expect(schema.safeParse(row).error?.issues ?? []).toEqual([]);
  });
});

describe("line rules", () => {
  it("weekly is only for spending lines", () => {
    const r = lineSchema.safeParse({ ...loyer(), frequency: "weekly" });
    expect(r.success).toBe(false);
    expect(paths(r)).toEqual([["frequency"]]);
    expect(
      lineSchema.safeParse({
        ...loyer(),
        kind: "spending",
        dueDay: null,
        frequency: "weekly",
      }).success,
    ).toBe(true);
  });

  it.each(["income", "bill", "savings"] as const)(
    "a %s line needs a due day",
    (kind) => {
      const base = kind === "savings" ? { potId: X.pots.voyage } : {};
      const r = lineSchema.safeParse({
        ...loyer(),
        ...base,
        kind,
        dueDay: null,
      });
      expect(paths(r)).toEqual([["dueDay"]]);
      expect(r.error?.issues[0]?.message).toBe("Choisis un jour entre 1 et 31");
    },
  );

  it("a spending line needs no due day", () => {
    expect(
      lineSchema.safeParse({ ...loyer(), kind: "spending", dueDay: null })
        .success,
    ).toBe(true);
  });

  it("the due day is 1 to 31", () => {
    expect(paths(lineSchema.safeParse({ ...loyer(), dueDay: 32 }))).toEqual([
      ["dueDay"],
    ]);
    expect(paths(lineSchema.safeParse({ ...loyer(), dueDay: 0 }))).toEqual([
      ["dueDay"],
    ]);
  });

  it("the amount is more than 0", () => {
    const r = lineSchema.safeParse({ ...loyer(), amount: 0 });
    expect(paths(r)).toEqual([["amount"]]);
    expect(r.error?.issues[0]?.message).toBe(
      "Le montant doit être supérieur à 0",
    );
  });

  it("the amount is whole cents", () => {
    expect(paths(lineSchema.safeParse({ ...loyer(), amount: 780.5 }))).toEqual([
      ["amount"],
    ]);
  });

  it("a line needs a name", () => {
    const r = lineSchema.safeParse({ ...loyer(), name: "  " });
    expect(paths(r)).toEqual([["name"]]);
    expect(r.error?.issues[0]?.message).toBe("Donne un nom à cette ligne");
  });

  it("once needs its month", () => {
    const r = lineSchema.safeParse({
      ...loyer(),
      frequency: "once",
      anchorMonth: null,
    });
    expect(paths(r)).toEqual([["anchorMonth"]]);
    expect(
      lineSchema.safeParse({
        ...loyer(),
        frequency: "once",
        anchorMonth: "2027-03",
      }).success,
    ).toBe(true);
  });

  it("the end month is not before the start month", () => {
    const r = lineSchema.safeParse({
      ...loyer(),
      startMonth: "2027-03",
      endMonth: "2027-02",
    });
    expect(paths(r)).toEqual([["endMonth"]]);
    expect(r.error?.issues[0]?.message).toBe("La fin doit être après le début");
    expect(
      lineSchema.safeParse({
        ...loyer(),
        startMonth: "2027-03",
        endMonth: "2027-03",
      }).success,
    ).toBe(true);
  });

  it("a savings line needs its pot", () => {
    const voyage = W.lines.find((l) => l.id === X.lines.voyage);
    expect(paths(lineSchema.safeParse({ ...voyage, potId: null }))).toEqual([
      ["potId"],
    ]);
  });

  it("instalment total and count go together", () => {
    expect(
      paths(lineSchema.safeParse({ ...loyer(), instalmentTotal: 120000 })),
    ).toEqual([["instalmentCount"]]);
  });

  it("an instalment count of 0 says how to fix it", () => {
    const r = lineSchema.safeParse({
      ...loyer(),
      instalmentTotal: 120000,
      instalmentCount: 0,
    });
    expect(r.success ? [] : r.error.issues.map((i) => i.message)).toContain(
      "Indique au moins 1 mois",
    );
  });

  it("create applies the same rules, id optional", () => {
    const {
      id: _id,
      createdAt: _c,
      updatedAt: _u,
      archivedAt: _a,
      ...fields
    } = loyer();
    expect(lineCreateSchema.safeParse(fields).success).toBe(true);
    expect(
      paths(lineCreateSchema.safeParse({ ...fields, frequency: "weekly" })),
    ).toEqual([["frequency"]]);
  });
});

describe("transaction rules", () => {
  const salaire = () => {
    const t = W.transactions.find((x) => x.id === X.transactions.salaire);
    if (!t) throw new Error("no Salaire");
    // A write body: the stored row minus what only the server sets.
    const { clientOpId: _, ...body } = t;
    return body;
  };

  it("the amount is more than 0", () => {
    expect(
      paths(transactionUpsertSchema.safeParse({ ...salaire(), amount: 0 })),
    ).toEqual([["amount"]]);
    expect(
      paths(transactionUpsertSchema.safeParse({ ...salaire(), amount: -100 })),
    ).toEqual([["amount"]]);
  });

  it("an adjustment is signed, never 0", () => {
    expect(
      transactionUpsertSchema.safeParse({
        ...salaire(),
        type: "adjustment",
        amount: -1240,
      }).success,
    ).toBe(true);
    expect(
      paths(
        transactionUpsertSchema.safeParse({
          ...salaire(),
          type: "adjustment",
          amount: 0,
        }),
      ),
    ).toEqual([["amount"]]);
  });

  it("a transfer goes somewhere else", () => {
    const t = { ...salaire(), type: "transfer" as const, lineId: null };
    expect(paths(transactionUpsertSchema.safeParse(t))).toEqual([
      ["toAccountId"],
    ]);
    const same = transactionUpsertSchema.safeParse({
      ...t,
      toAccountId: t.accountId,
    });
    expect(paths(same)).toEqual([["toAccountId"]]);
    expect(same.error?.issues[0]?.message).toBe(
      "Choisis deux comptes différents",
    );
    expect(
      transactionUpsertSchema.safeParse({
        ...t,
        accountId: X.accounts.livretA,
        potId: X.pots.voyage,
        toAccountId: X.accounts.livretA,
        toPotId: X.pots.epargneGenerale,
      }).success,
    ).toBe(true);
  });

  it("only a transfer has a destination", () => {
    expect(
      paths(
        transactionUpsertSchema.safeParse({
          ...salaire(),
          toAccountId: X.accounts.livretA,
        }),
      ),
    ).toEqual([["toAccountId"]]);
  });

  it("the upsert body applies the same rules", () => {
    const body = {
      type: "expense",
      amount: 0,
      date: "2026-12-10",
      accountId: X.accounts.compteCourant,
    };
    expect(paths(transactionUpsertSchema.safeParse(body))).toEqual([
      ["amount"],
    ]);
    expect(
      transactionUpsertSchema.safeParse({ ...body, amount: 1290 }).success,
    ).toBe(true);
  });
});

describe("month start rules", () => {
  it("start day is 1 to 31", () => {
    expect(
      monthStartRuleSchema.safeParse({ fromMonth: "2026-07", startDay: 31 })
        .success,
    ).toBe(true);
    expect(
      monthStartRuleSchema.safeParse({ fromMonth: "2026-07", startDay: 32 })
        .success,
    ).toBe(false);
    expect(
      monthStartRuleSchema.safeParse({ fromMonth: "2026-13", startDay: 5 })
        .success,
    ).toBe(false);
  });
});

describe("amount messages (09-content, Errors)", () => {
  it("a missing amount says Indique un montant", () => {
    const r = positiveCentsSchema.safeParse(undefined);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe("Indique un montant");
  });
  it("an amount over 99 999 999,99 € is too large", () => {
    expect(positiveCentsSchema.safeParse(MAX_CENTS).success).toBe(true);
    const r = positiveCentsSchema.safeParse(MAX_CENTS + 1);
    expect(r.error?.issues[0]?.message).toBe("Montant trop élevé");
    expect(centsSchema.safeParse(-MAX_CENTS - 1).success).toBe(false);
  });
});

describe("hardening (phase 2 hardening plan, Task C1)", () => {
  const salaire = () => {
    const t = W.transactions.find((x) => x.id === X.transactions.salaire);
    if (!t) throw new Error("no Salaire");
    // A write body: the stored row minus what only the server sets.
    const { clientOpId: _, ...body } = t;
    return body;
  };

  it("a stored row parses even when a later FK change broke a write rule", () => {
    // A pot-to-account transfer whose pot was deleted: potId set to null leaves
    // a transfer to its own account, which a write would refuse.
    const row = {
      ...salaire(),
      type: "transfer" as const,
      lineId: null,
      potId: null,
      toAccountId: salaire().accountId,
    };
    expect(
      transactionSchema.safeParse({ ...row, clientOpId: null }).success,
    ).toBe(true);
    expect(transactionUpsertSchema.safeParse(row).success).toBe(false);
  });

  it("free text with U+0000 is a 400, not a database error", () => {
    const nul = transactionUpsertSchema.safeParse({
      ...salaire(),
      description: "x\u0000",
    });
    expect(nul.success).toBe(false);
    expect(nul.error?.issues[0]?.message).toBe("La requête est invalide.");
    expect(
      transactionUpsertSchema.safeParse({ ...salaire(), tags: ["a\u0000"] })
        .success,
    ).toBe(false);
    expect(
      groupSchema.safeParse({ ...W.groups[0], name: "G\u0000" }).success,
    ).toBe(false);
  });

  it("a sort order fits a Postgres integer", () => {
    const g = W.groups[0];
    expect(
      groupSchema.safeParse({ ...g, sortOrder: 2_147_483_647 }).success,
    ).toBe(true);
    expect(
      groupSchema.safeParse({ ...g, sortOrder: 2_147_483_648 }).success,
    ).toBe(false);
  });
});

describe("owner round contracts (Task K1)", () => {
  const courses = () => {
    const line = W.lines.find((l) => l.id === X.lines.courses);
    if (!line) throw new Error("no Courses");
    return { ...line };
  };
  const pharmacie = () => {
    // A 7,40 € expense with no line, as a write body.
    const t = W.transactions.find(
      (x) => x.lineId === null && x.type === "expense",
    );
    if (!t) throw new Error("no hors plan expense");
    const { clientOpId: _, ...body } = t;
    return body;
  };

  const storedRow = () => {
    const t = W.transactions.find(
      (x) => x.lineId === null && x.type === "expense",
    );
    if (!t) throw new Error("no hors plan expense");
    return { ...t };
  };

  it("a weekly spending line can fall on a weekday", () => {
    const r = lineSchema.safeParse({ ...courses(), weekDay: 3 });
    expect(r.success).toBe(true);
    expect(r.data?.weekDay).toBe(3);
  });

  it("only a weekly line has a day", () => {
    const r = lineSchema.safeParse({ ...loyer(), weekDay: 3 });
    expect(paths(r)).toEqual([["weekDay"]]);
    expect(r.error?.issues[0]?.message).toBe(
      "Seule une ligne prévue par semaine peut avoir un jour",
    );
    expect(
      paths(lineCreateSchema.safeParse({ ...loyer(), weekDay: 3 })),
    ).toEqual([["weekDay"]]);
  });

  it("a day is ISO, 1 Monday … 7 Sunday", () => {
    for (const weekDay of [0, 8, 2.5]) {
      expect(lineSchema.safeParse({ ...courses(), weekDay }).success).toBe(
        false,
      );
    }
  });

  it("a line stored before the round reads no day", () => {
    const { weekDay: _, ...old } = courses();
    expect(lineSchema.parse(old).weekDay).toBeNull();
    expect(lineCreateSchema.parse(old).weekDay).toBeNull();
  });

  it("an expense's name is trimmed, never blank, 60 characters at most", () => {
    expect(
      transactionUpsertSchema.parse({ ...pharmacie(), name: "  Pharmacie  " })
        .name,
    ).toBe("Pharmacie");
    expect(
      paths(transactionUpsertSchema.safeParse({ ...pharmacie(), name: "   " })),
    ).toEqual([["name"]]);
    const long = transactionUpsertSchema.safeParse({
      ...pharmacie(),
      name: "a".repeat(61),
    });
    expect(paths(long)).toEqual([["name"]]);
    expect(long.error?.issues[0]?.message).toBe("60 caractères au maximum");
    expect(
      transactionUpsertSchema.safeParse({
        ...pharmacie(),
        name: "a".repeat(60),
      }).success,
    ).toBe(true);
  });

  it("an emoji comes from the list on a write, not on a stored row", () => {
    expect(
      transactionUpsertSchema.parse({ ...pharmacie(), emoji: "💊" }).emoji,
    ).toBe("💊");
    for (const emoji of ["🦄", "ab", ""]) {
      expect(
        paths(transactionUpsertSchema.safeParse({ ...pharmacie(), emoji })),
      ).toEqual([["emoji"]]);
    }
    const stored = storedRow();
    expect(
      transactionSchema.safeParse({ ...stored, emoji: "🦄" }).success,
    ).toBe(true);
  });

  it("an expense, a refund or an income has a name or an emoji (quick add)", () => {
    expect(
      transactionUpsertSchema.safeParse({
        ...pharmacie(),
        type: "refund",
        name: "Pharmacie",
        emoji: "💊",
      }).success,
    ).toBe(true);
    expect(
      transactionUpsertSchema.safeParse({
        ...salaireBody(),
        name: "Vinted",
        emoji: "👕",
      }).success,
    ).toBe(true);
    expect(
      paths(
        transactionUpsertSchema.safeParse({
          ...transferBody(),
          name: "Voyage",
          emoji: "💊",
        }),
      ),
    ).toEqual([["name"], ["emoji"]]);
  });

  it("rows and bodies from before the round read neither", () => {
    const { name: _n, emoji: _e, ...old } = storedRow();
    const row = transactionSchema.parse(old);
    expect([row.name, row.emoji]).toEqual([null, null]);
    const { name: _bn, emoji: _be, ...oldBody } = pharmacie();
    const body = transactionUpsertSchema.parse(oldBody);
    expect([body.name, body.emoji]).toEqual([null, null]);
  });
});

const transferBody = () => {
  const t = W.transactions.find((x) => x.id === X.transactions.virementVoyage);
  if (!t) throw new Error("no Virement Voyage");
  const { clientOpId: _, ...body } = t;
  return body;
};

const salaireBody = () => {
  const t = W.transactions.find((x) => x.id === X.transactions.salaire);
  if (!t) throw new Error("no Salaire");
  const { clientOpId: _, ...body } = t;
  return body;
};

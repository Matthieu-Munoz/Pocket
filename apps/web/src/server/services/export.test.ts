// GET export.json and GET export.zip (Phase 6 plan, Tasks X1 and X2;
// patterns.md § Export, 09-content § Export files): everything, in one
// snapshot. The JSON keeps cents, ISO dates and ids; the zip holds one CSV per
// table, French-spreadsheet friendly.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type ExportJson,
  exportJsonSchema,
  type IsoDate,
  type MonthKey,
  newId,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { unzipSync } from "fflate";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { insertBaselineWorld } from "./baseline.fixture";
import {
  CSV_FILES,
  csvAmount,
  csvFile,
  csvFiles,
  exportJsonResponse,
  exportZipResponse,
  readExport,
} from "./export";

const A = exampleIds.accounts;
const L = exampleIds.lines;
const T = exampleIds.transactions;
const today = "2026-12-10" as IsoDate;
const now = new Date("2026-12-10T18:00:00.000Z");

/** A name with everything a CSV cell must escape. */
const TRICKY_NAME = 'Resto; "Léa"';
const TRICKY_DESCRIPTION = 'Dîner; "chez Léa"\nà Lyon';
const TRICKY_ID = newId();
const DELETED_AT = "2026-12-09T08:15:00.000Z";
const CHECK_IN_ID = newId();

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertBaselineWorld(t.db);
  // What the baseline lacks: a soft-deleted operation, a weekly line on a
  // day, a tricky name, a done check-in and a write into a closed month.
  await t.db
    .update(schema.transactions)
    .set({ deletedAt: DELETED_AT })
    .where(sql`${schema.transactions.id} = ${T.cordonnerie}`);
  await t.db
    .update(schema.lines)
    .set({ weekDay: 3 })
    .where(sql`${schema.lines.id} = ${L.courses}`);
  await t.db.insert(schema.transactions).values({
    id: TRICKY_ID,
    type: "expense",
    amount: 123456,
    date: "2026-12-08" as IsoDate,
    accountId: A.compteCourant,
    name: TRICKY_NAME,
    emoji: "🍝",
    description: TRICKY_DESCRIPTION,
    source: "manual",
    beforePocket: false,
  });
  await t.db.insert(schema.lineOverrides).values({
    lineId: L.courses,
    month: "2026-12" as MonthKey,
    amount: -2000,
  });
  await t.db.insert(schema.checkIns).values({
    id: CHECK_IN_ID,
    week: "2026-12-07" as IsoDate,
    doneAt: "2026-12-13T18:05:00.000Z",
  });
  await t.db.insert(schema.closedMonthEdits).values({
    month: "2026-11" as MonthKey,
    transactionId: T.horsPlanApresCloture,
    kind: "added",
  });
});

const count = async (table: string): Promise<number> => {
  const rows = await t.db.execute<{ n: string }>(
    sql`select count(*)::text as n from ${sql.identifier(table)}`,
  );
  return Number(rows[0]?.n);
};

describe("readExport (JSON)", () => {
  it("holds every row of every table, sync_ops left out", async () => {
    const data = await readExport(t.db, { now });
    expect(data.version).toBe(1);
    expect(data.exportedAt).toBe(now.toISOString());
    expect(data.settings.id).toBe(exampleIds.settings);
    const tables: [keyof ExportJson, string][] = [
      ["rules", "month_start_rules"],
      ["accounts", "accounts"],
      ["pots", "pots"],
      ["groups", "groups"],
      ["lines", "lines"],
      ["overrides", "line_overrides"],
      ["transactions", "transactions"],
      ["tags", "tags"],
      ["pendingTransfers", "pending_transfers"],
      ["carried", "carried_entries"],
      ["closes", "month_closes"],
      ["checkIns", "check_ins"],
      ["closedMonthEdits", "closed_month_edits"],
    ];
    for (const [key, table] of tables) {
      const rows = data[key] as unknown[];
      expect(rows.length, key).toBe(await count(table));
      expect(rows.length, key).toBeGreaterThan(0);
    }
    // Every tag link, on its transaction.
    const links = data.transactions.reduce((n, tx) => n + tx.tags.length, 0);
    expect(links).toBe(await count("transaction_tags"));
    expect(links).toBeGreaterThan(0);
    expect("syncOps" in data).toBe(false);
  });

  it("includes soft-deleted operations with their deletion date", async () => {
    const data = await readExport(t.db, { now });
    const deleted = data.transactions.find((tx) => tx.id === T.cordonnerie);
    expect(deleted?.deletedAt).toBe(DELETED_AT);
  });

  it("parses with exportJsonSchema, amounts in integer cents", async () => {
    const data = await readExport(t.db, { now });
    const reparsed = exportJsonSchema.parse(JSON.parse(JSON.stringify(data)));
    expect(reparsed).toEqual(data);
    const amounts = [
      ...data.accounts.map((a) => a.startingBalance),
      ...data.pots.map((p) => p.startingBalance),
      ...data.lines.map((l) => l.amount),
      ...data.overrides.map((o) => o.amount),
      ...data.transactions.map((tx) => tx.amount),
      ...data.pendingTransfers.map((p) => p.amount),
      ...data.carried.map((c) => c.amount),
      ...data.closes.map((c) => c.snapshot.leftover),
    ];
    for (const amount of amounts) expect(Number.isInteger(amount)).toBe(true);
    const tricky = data.transactions.find((tx) => tx.id === TRICKY_ID);
    expect(tricky?.amount).toBe(123456);
  });

  it("reads one snapshot: a write between two table reads doesn't show", async () => {
    const before = await count("transactions");
    const data = await readExport(t.db, {
      now,
      // After the first table read, another connection writes and commits.
      between: async () => {
        await t.db.insert(schema.transactions).values({
          type: "expense",
          amount: 500,
          date: "2026-12-10" as IsoDate,
          accountId: A.compteCourant,
          source: "manual",
          beforePocket: false,
        });
        await t.db
          .update(schema.accounts)
          .set({ name: "Renommé" })
          .where(sql`${schema.accounts.id} = ${A.compteCourant}`);
      },
    });
    expect(await count("transactions")).toBe(before + 1);
    expect(data.transactions).toHaveLength(before);
    expect(data.accounts.find((a) => a.id === A.compteCourant)?.name).toBe(
      "Compte courant",
    );
  });
});

describe("exportJsonResponse", () => {
  it("downloads pocket-export-[Paris date].json", async () => {
    const res = await exportJsonResponse(t.db, { now, today });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe(
      "application/json; charset=utf-8",
    );
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="pocket-export-2026-12-10.json"',
    );
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = exportJsonSchema.parse(await res.json());
    expect(body.transactions.length).toBe(await count("transactions"));
  });
});

// ---- CSV ----

/** A `;` CSV reader (RFC 4180 quoting), as a spreadsheet opens the file. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ";") {
      row.push(cell);
      cell = "";
    } else if (c === "\r" && text[i + 1] === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else cell += c;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** `1234,56` / `-12,00` back to cents, without a float. */
function cents(cell: string): number {
  const m = /^(-?)(\d+),(\d{2})$/.exec(cell);
  if (!m) throw new Error(`Not an amount: "${cell}"`);
  return (m[1] ? -1 : 1) * (Number(m[2]) * 100 + Number(m[3]));
}

/** 09-content § Export files, in order. */
const HEADERS: Record<string, string[]> = {
  "operations.csv": [
    "Date",
    "Type",
    "Montant",
    "Compte",
    "Poche",
    "Vers le compte",
    "Vers la poche",
    "Ligne",
    "Compte pour",
    "Nom",
    "Emoji",
    "Description",
    "Étiquettes",
    "Payée avec la poche",
    "Avant Pocket",
    "Origine",
    "Supprimée le",
    "Id",
  ],
  "lignes.csv": [
    "Groupe",
    "Nom",
    "Genre",
    "Montant",
    "Fréquence",
    "Jour",
    "Premier mois",
    "Jour du mois",
    "À partir de",
    "Jusqu’à",
    "Automatique",
    "Abonnement",
    "Report",
    "Compte par défaut",
    "Poche",
    "Payée par la poche",
    "Prêt",
    "Montant total",
    "Nombre de paiements",
    "Archivée le",
    "Id",
  ],
  "montants-par-mois.csv": ["Ligne", "Mois", "Montant", "Id"],
  "groupes.csv": ["Nom", "Icône", "Couleur", "Archivé le", "Id"],
  "comptes.csv": [
    "Nom",
    "Type",
    "Solde de départ",
    "Date de départ",
    "Vérifié le",
    "Archivé le",
    "Id",
  ],
  "poches.csv": [
    "Compte",
    "Nom",
    "Icône",
    "Solde de départ",
    "Objectif",
    "Pour",
    "Archivée le",
    "Id",
  ],
  "virements-a-faire.csv": [
    "Genre",
    "De",
    "Depuis la poche",
    "Vers",
    "Vers la poche",
    "Montant",
    "Mois",
    "Fait le",
    "Supprimé le",
    "Id",
  ],
  "mois.csv": [
    "Mois",
    "Du",
    "Au",
    "Clôturé le",
    "Rouvert le",
    "Revenus",
    "Dépenses",
    "Épargne",
    "Hors plan",
    "Reste du mois",
    "Choix",
    "Id",
  ],
  "reports.csv": [
    "Vers le mois",
    "Montant",
    "Raison",
    "Depuis le mois",
    "Ligne",
    "Id",
  ],
  "etiquettes.csv": ["Nom", "Id"],
  "debut-du-mois.csv": ["À partir de", "Jour"],
  "points-de-la-semaine.csv": ["Semaine du", "Fait le", "Id"],
};

describe("csvAmount", () => {
  it("formats cents with a decimal comma, a plain minus and nothing else", () => {
    expect(csvAmount(123456)).toBe("1234,56");
    expect(csvAmount(-1200)).toBe("-12,00");
    expect(csvAmount(5)).toBe("0,05");
    expect(csvAmount(-5)).toBe("-0,05");
    expect(csvAmount(0)).toBe("0,00");
    expect(csvAmount(9_999_999_999)).toBe("99999999,99");
  });
});

describe("csvFile", () => {
  it("starts with the BOM, separates with ; and quotes what needs it", () => {
    const text = csvFile(
      ["Nom", "Id"],
      [
        ['a;b "c"\nd', "1"],
        ["plain", ""],
      ],
    );
    expect(text.startsWith("﻿")).toBe(true);
    expect(text).toBe('﻿Nom;Id\r\n"a;b ""c""\nd";1\r\nplain;\r\n');
    expect(parseCsv(text.slice(1))).toEqual([
      ["Nom", "Id"],
      ['a;b "c"\nd', "1"],
      ["plain", ""],
    ]);
  });
});

describe("csvFiles", () => {
  let data: ExportJson;
  let files: Record<string, string[][]>;

  beforeEach(async () => {
    data = await readExport(t.db, { now });
    files = Object.fromEntries(
      Object.entries(csvFiles(data)).map(([name, text]) => {
        expect(text.startsWith("﻿"), name).toBe(true);
        return [name, parseCsv(text.slice(1))];
      }),
    );
  });

  /** The rows of a file as header → cell records. */
  const records = (name: string): Record<string, string>[] => {
    const [header, ...rows] = files[name] ?? [];
    return rows.map((r) =>
      Object.fromEntries((header ?? []).map((h, i) => [h, r[i] ?? ""])),
    );
  };
  const byId = (name: string, id: string) =>
    records(name).find((r) => r.Id === id);
  const total = (name: string, column: string) =>
    records(name).reduce((n, r) => n + (r[column] ? cents(r[column]) : 0), 0);

  it("has the 12 files of 09-content, with their French headers in order", () => {
    expect(Object.keys(files).sort()).toEqual([...CSV_FILES].sort());
    expect([...CSV_FILES].sort()).toEqual(Object.keys(HEADERS).sort());
    for (const [name, headers] of Object.entries(HEADERS)) {
      expect(files[name]?.[0], name).toEqual(headers);
      for (const row of files[name]?.slice(1) ?? []) {
        expect(row, name).toHaveLength(headers.length);
      }
    }
  });

  it("has one row per JSON row", () => {
    const rows = (name: string) => (files[name]?.length ?? 0) - 1;
    expect(rows("operations.csv")).toBe(data.transactions.length);
    expect(rows("lignes.csv")).toBe(data.lines.length);
    expect(rows("montants-par-mois.csv")).toBe(data.overrides.length);
    expect(rows("groupes.csv")).toBe(data.groups.length);
    expect(rows("comptes.csv")).toBe(data.accounts.length);
    expect(rows("poches.csv")).toBe(data.pots.length);
    expect(rows("virements-a-faire.csv")).toBe(data.pendingTransfers.length);
    expect(rows("mois.csv")).toBe(data.closes.length);
    expect(rows("reports.csv")).toBe(data.carried.length);
    expect(rows("etiquettes.csv")).toBe(data.tags.length);
    expect(rows("debut-du-mois.csv")).toBe(data.rules.length);
    expect(rows("points-de-la-semaine.csv")).toBe(data.checkIns.length);
  });

  it("sums to the JSON's totals, file by file", () => {
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    expect(total("operations.csv", "Montant")).toBe(
      sum(data.transactions.map((x) => x.amount)),
    );
    expect(total("lignes.csv", "Montant")).toBe(
      sum(data.lines.map((x) => x.amount)),
    );
    expect(total("montants-par-mois.csv", "Montant")).toBe(
      sum(data.overrides.map((x) => x.amount)),
    );
    expect(total("comptes.csv", "Solde de départ")).toBe(
      sum(data.accounts.map((x) => x.startingBalance)),
    );
    expect(total("poches.csv", "Solde de départ")).toBe(
      sum(data.pots.map((x) => x.startingBalance)),
    );
    expect(total("virements-a-faire.csv", "Montant")).toBe(
      sum(data.pendingTransfers.map((x) => x.amount)),
    );
    expect(total("reports.csv", "Montant")).toBe(
      sum(data.carried.map((x) => x.amount)),
    );
    expect(total("mois.csv", "Reste du mois")).toBe(
      sum(data.closes.map((x) => x.snapshot.leftover)),
    );
    expect(total("mois.csv", "Revenus")).toBe(
      sum(data.closes.map((x) => x.snapshot.income)),
    );
    expect(total("mois.csv", "Dépenses")).toBe(
      sum(
        data.closes.map(
          (x) => x.snapshot.bills + x.snapshot.spending + x.snapshot.unplanned,
        ),
      ),
    );
  });

  it("writes operations in French: dates, types, names, oui / non", () => {
    expect(byId("operations.csv", T.loyer)).toMatchObject({
      Date: "05/12/2026",
      Type: "Dépense",
      Montant: "780,00",
      Compte: "Compte courant",
      Ligne: "Loyer",
      "Avant Pocket": "non",
      Origine: "Automatique",
      "Supprimée le": "",
    });
    expect(byId("operations.csv", T.virementVoyage)).toMatchObject({
      Type: "Virement",
      "Vers le compte": "Livret A",
      Origine: "À valider",
    });
    // Paris time: 08:15 UTC is 09:15 in December.
    expect(byId("operations.csv", T.cordonnerie)?.["Supprimée le"]).toBe(
      "09/12/2026 09:15",
    );
  });

  it("round-trips a name and a description with ;, quotes and a line break", () => {
    expect(byId("operations.csv", TRICKY_ID)).toMatchObject({
      Date: "08/12/2026",
      Montant: "1234,56",
      Nom: TRICKY_NAME,
      Emoji: "🍝",
      Description: TRICKY_DESCRIPTION,
      Ligne: "",
      Étiquettes: "",
      Origine: "Manuelle",
    });
  });

  it("joins tags with a comma", () => {
    const tagged = data.transactions.find((x) => x.tags.length > 0);
    expect(tagged).toBeDefined();
    expect(byId("operations.csv", tagged?.id ?? "")?.Étiquettes).toBe(
      tagged?.tags.join(", "),
    );
  });

  it("writes lines with their glossary words and a weekly line's day", () => {
    expect(byId("lignes.csv", L.courses)).toMatchObject({
      Nom: "Courses",
      Genre: "Dépense courante",
      Montant: "35,00",
      Fréquence: "Chaque semaine",
      Jour: "Mercredi",
      "Jour du mois": "",
      Automatique: "non",
    });
    expect(byId("lignes.csv", L.loyer)).toMatchObject({
      Genre: "Charge",
      Fréquence: "Tous les mois",
      Jour: "",
      "Jour du mois": "5",
    });
    expect(byId("lignes.csv", L.salaire)?.Genre).toBe("Revenu");
    expect(byId("lignes.csv", L.voyage)).toMatchObject({
      Genre: "Épargne",
      Poche: "Voyage",
    });
  });

  it("writes accounts, months and the done check-ins", () => {
    expect(byId("comptes.csv", A.especes)?.Type).toBe("Espèces");
    expect(records("montants-par-mois.csv")[0]).toMatchObject({
      Ligne: "Courses",
      Mois: "2026-12",
      Montant: "-20,00",
    });
    expect(byId("points-de-la-semaine.csv", CHECK_IN_ID)).toEqual({
      "Semaine du": "07/12/2026",
      "Fait le": "13/12/2026 19:05",
      Id: CHECK_IN_ID,
    });
    expect(byId("mois.csv", exampleIds.closes.juillet)).toMatchObject({
      Mois: "2026-07",
      Du: "05/07/2026",
      Au: "04/08/2026",
      "Clôturé le": "05/08/2026 11:00",
      "Rouvert le": "",
      "Reste du mois": "140,00",
      Choix: "Poche Voyage",
    });
    expect(byId("mois.csv", exampleIds.closes.aout)?.Choix).toBe("Gardé");
    // Dépenses for a month is bills + spending + hors plan (reports.md §
    // figures), so Revenus − Dépenses − Épargne gives Reste du mois.
    expect(byId("mois.csv", exampleIds.closes.novembre)).toMatchObject({
      Dépenses: "2094,43",
      "Hors plan": "512,05",
    });
    expect(records("debut-du-mois.csv")[0]).toEqual({
      "À partir de": data.rules[0]?.fromMonth,
      Jour: String(data.rules[0]?.startDay),
    });
  });
});

describe("exportZipResponse", () => {
  it("downloads pocket-export-[Paris date].zip holding the 12 CSV files", async () => {
    const res = await exportZipResponse(t.db, { now, today });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/zip");
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="pocket-export-2026-12-10.zip"',
    );
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const zip = unzipSync(new Uint8Array(await res.arrayBuffer()));
    expect(Object.keys(zip).sort()).toEqual([...CSV_FILES].sort());
    const bytes = zip["operations.csv"] ?? new Uint8Array();
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const ops = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
    expect(ops.startsWith("﻿Date;Type;Montant;")).toBe(true);
    expect(parseCsv(ops.slice(1))).toHaveLength(
      (await count("transactions")) + 1,
    );
  });
});

// The export's builders, pure (Phase 6 plan, Decisions: Export; 09-content §
// Export files). The files built from a whole exported database are tested by
// the web's export service (apps/web/src/server/services/export.test.ts).
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { type ExportJson, exportJsonSchema } from "../api/export";
import { exampleWorld } from "../fixtures/example-world";
import { groupIconLabel } from "../ui/group-icons";
import {
  CSV_FILES,
  csvAmount,
  csvCell,
  csvDate,
  csvFile,
  csvFiles,
  csvTime,
  exportFileName,
  exportJsonText,
  exportZip,
} from "./index";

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

describe("cells", () => {
  it("dates dd/mm/yyyy, times in Paris, empty for none", () => {
    expect(csvDate("2026-12-05" as never)).toBe("05/12/2026");
    expect(csvDate(null)).toBe("");
    expect(csvTime("2026-12-13T18:05:00.000Z" as never)).toBe(
      "13/12/2026 19:05",
    );
    expect(csvTime("2026-07-01T10:00:00.000Z" as never)).toBe(
      "01/07/2026 12:00",
    );
    expect(csvTime(null)).toBe("");
  });

  it("quotes a cell holding a separator (; , or a tab), a quote or a line break", () => {
    expect(csvCell("Courses")).toBe("Courses");
    expect(csvCell('a;"b"')).toBe('"a;""b"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell("Pain, =1+1")).toBe('"Pain, =1+1"');
    expect(csvCell("a\tb")).toBe('"a\tb"');
    expect(csvCell("12,50")).toBe("12,50");
  });
});

describe("formula cells (Phase 7, R2: a spreadsheet never runs a name)", () => {
  it.each(["=", "+", "-", "@", "\t", "\r"])(
    "a text cell starting with %j is prefixed with '",
    (c) => {
      const value = `${c}HYPERLINK("http://x";"y")`;
      const cell = csvCell(value);
      expect(cell.replace(/^"/, "").startsWith(`'${c}`)).toBe(true);
      const text = csvFile(["Nom"], [[value]]);
      expect(parseCsv(text.slice(1))[1]).toEqual([`'${value}`]);
    },
  );

  it("an amount stays a number: a negative amount keeps its plain minus", () => {
    expect(csvCell(csvAmount(-1200))).toBe("-12,00");
    expect(csvCell(csvAmount(-99_999))).toBe("-999,99");
  });

  it("a cell starting with anything else is untouched", () => {
    expect(csvCell("Courses = 12")).toBe("Courses = 12");
    expect(csvCell("'déjà")).toBe("'déjà");
  });

  it("in the files: a name starting with = is neutralised in the CSV, the JSON keeps it", () => {
    const data = worldExport();
    const first = data.transactions[0];
    if (!first) throw new Error("no transaction");
    const evil = "=1+1";
    const changed: ExportJson = {
      ...data,
      accounts: data.accounts.map((a, i) =>
        i === 0 ? { ...a, name: "@SUM(A1)" } : a,
      ),
      transactions: data.transactions.map((t) =>
        t.id === first.id ? { ...t, name: evil, tags: ["-tag"] } : t,
      ),
    };
    const files = csvFiles(changed);
    const ops = parseCsv(files["operations.csv"].slice(1));
    const row = ops.find((r) => r.at(-1) === first.id);
    expect(row).toContain(`'${evil}`);
    expect(row).toContain("'-tag");
    expect(row).not.toContain(evil);
    const comptes = parseCsv(files["comptes.csv"].slice(1));
    expect(comptes[1]?.[0]).toBe("'@SUM(A1)");
    expect(
      JSON.parse(exportJsonText(changed)).transactions.find(
        (t: { id: string }) => t.id === first.id,
      ).name,
    ).toBe(evil);
  });
});

describe("the files", () => {
  it("are named with the Paris date", () => {
    expect(exportFileName("2026-12-10" as never, "zip")).toBe(
      "pocket-export-2026-12-10.zip",
    );
  });

  it("mois.csv: a shared leftover gives both amounts in Choix (D14)", () => {
    const data = worldExport();
    const nov = data.closes.find((c) => c.month === "2026-11");
    if (!nov) throw new Error("no novembre");
    const potId = (nov.leftoverChoice as { potId: string }).potId;
    const shared: ExportJson = {
      ...data,
      pendingTransfers: [],
      carried: [],
      closes: data.closes.map((c) =>
        c.id === nov.id
          ? {
              ...c,
              leftoverChoice: { kind: "pot", potId, amount: 8000 },
              leftoverSplit: { pot: 8000, nextMonth: 4640 },
            }
          : c,
      ),
    } as ExportJson;
    const rows = parseCsv(csvFiles(shared)["mois.csv"].replace(/^\uFEFF/, ""));
    const row = rows.find((r) => r[0] === "2026-11");
    const pot = data.pots.find((p) => p.id === potId)?.name;
    expect(row?.[10]).toBe(`Poche ${pot} 80,00 ; gardé 46,40`);
  });

  it("lignes.csv: Icône after Nom, the line's own else its group's (D14.6)", () => {
    const data = worldExport();
    const [first, second] = data.lines;
    if (!first || !second) throw new Error("no lines");
    const own: ExportJson = {
      ...data,
      lines: data.lines.map((l) =>
        l.id === first.id ? { ...l, icon: "movie" } : l,
      ),
    };
    const rows = parseCsv(csvFiles(own)["lignes.csv"].replace(/^\uFEFF/, ""));
    expect(rows[0]?.slice(0, 4)).toEqual(["Groupe", "Nom", "Icône", "Genre"]);
    const byId = (id: string) => rows.find((r) => r.at(-1) === id);
    expect(byId(first.id)?.[2]).toBe("Cinéma");
    const groupIcon = data.groups.find((g) => g.id === second.groupId)?.icon;
    expect(byId(second.id)?.[2]).toBe(
      groupIcon ? groupIconLabel(groupIcon) : "",
    );
  });

  it("lists the 12 files of 09-content", () => {
    expect(CSV_FILES).toHaveLength(12);
  });
});

/** The example world as an export: no server, only the data. */
function worldExport(): ExportJson {
  const W = exampleWorld;
  return exportJsonSchema.parse({
    version: 1,
    exportedAt: "2026-12-10T18:00:00.000Z",
    settings: W.settings,
    rules: W.rules,
    accounts: W.accounts,
    pots: W.pots,
    groups: W.groups,
    lines: W.lines,
    overrides: W.overrides,
    transactions: W.transactions,
    tags: W.tags,
    pendingTransfers: W.pendingTransfers,
    carried: W.carried,
    closes: W.closes,
    checkIns: [],
    closedMonthEdits: [],
  });
}

describe("built from the data alone", () => {
  it("the JSON file reads back as the same export", () => {
    const data = worldExport();
    expect(exportJsonSchema.parse(JSON.parse(exportJsonText(data)))).toEqual(
      data,
    );
  });

  it("the zip holds the 12 CSV files, each with the BOM and one row per JSON row", () => {
    const data = worldExport();
    const files = unzipSync(exportZip(data));
    expect(Object.keys(files).sort()).toEqual([...CSV_FILES].sort());
    const text = (name: string) => strFromU8(files[name] as Uint8Array);
    for (const name of CSV_FILES)
      expect([...(files[name] as Uint8Array).slice(0, 3)]).toEqual([
        0xef, 0xbb, 0xbf,
      ]);
    const rows = (name: string) =>
      text(name)
        .split("\r\n")
        .filter((l: string) => l !== "").length - 1;
    expect(rows("operations.csv")).toBe(data.transactions.length);
    expect(rows("comptes.csv")).toBe(data.accounts.length);
    expect(rows("lignes.csv")).toBe(data.lines.length);
  });
});

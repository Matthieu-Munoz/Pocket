// Add's options on a phone (findings ledger WT3; add.md § Screen 2,
// pocket-components § Entry options): the chip row Android draws.
import type { IsoDate, MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { entryChips, sheetOfField } from "./entry-options";

const base = {
  type: "expense" as const,
  refund: false,
  description: "",
  tags: [] as string[],
  accountName: "Compte courant",
  date: "2026-12-10" as IsoDate,
  today: "2026-12-10" as IsoDate,
  countsFor: null as MonthKey | null,
  potName: null as string | null,
};

describe("entryChips", () => {
  it("Compte, Date, Remboursement, then Note and Étiquettes icon-only", () => {
    const chips = entryChips(base);
    expect(chips.map((c) => c.key)).toEqual([
      "account",
      "date",
      "refund",
      "description",
      "tags",
    ]);
    expect(chips.map((c) => c.label)).toEqual([
      "Compte courant",
      "Aujourd’hui",
      "Remboursement",
      "Note",
      "Étiquettes",
    ]);
    expect(chips.filter((c) => c.iconOnly).map((c) => c.key)).toEqual([
      "description",
      "tags",
    ]);
  });

  it("says field and value; an unset icon-only chip its name", () => {
    const [account, date, , note] = entryChips(base);
    expect(account?.spoken).toBe("Compte : Compte courant");
    expect(date?.spoken).toBe("Date : Aujourd’hui");
    expect(note?.spoken).toBe("Note");
  });

  it("names what is set: Hier, a day, the note, the first tag and a count", () => {
    const chips = entryChips({
      ...base,
      date: "2026-12-09" as IsoDate,
      description: "Cadeau Léa",
      tags: ["Anniv.", "Léa"],
    });
    expect(chips.find((c) => c.key === "date")?.label).toBe("Hier");
    expect(chips.find((c) => c.key === "description")).toMatchObject({
      label: "Cadeau Léa",
      iconOnly: false,
      spoken: "Note : Cadeau Léa",
    });
    expect(chips.find((c) => c.key === "tags")?.label).toBe("Anniv. +1");
    expect(
      entryChips({ ...base, date: "2026-12-08" as IsoDate }).find(
        (c) => c.key === "date",
      )?.label,
    ).toMatch(/^8 déc\.$/);
  });

  it("set extras sit after Date: Compte pour, the pot; a transfer has no Compte nor Remboursement", () => {
    const chips = entryChips({
      ...base,
      countsFor: "2026-12" as MonthKey,
      potName: "Voyage",
    });
    expect(chips.map((c) => c.key).slice(0, 4)).toEqual([
      "account",
      "date",
      "counts-for",
      "pot",
    ]);
    expect(chips.find((c) => c.key === "counts-for")?.label).toBe(
      "Compte pour décembre",
    );
    expect(chips.find((c) => c.key === "pot")?.label).toBe(
      "Payé avec la poche Voyage",
    );
    const transfer = entryChips({ ...base, type: "transfer" });
    expect(transfer.map((c) => c.key)).toEqual(["date", "description", "tags"]);
  });

  it("Remboursement is a toggle; the others open a sheet", () => {
    const chips = entryChips({ ...base, refund: true });
    expect(chips.find((c) => c.key === "refund")).toMatchObject({
      selected: true,
      opens: null,
    });
    expect(chips.find((c) => c.key === "account")?.opens).toBe("account");
    expect(chips.find((c) => c.key === "date")?.opens).toBe("date");
    expect(chips.find((c) => c.key === "tags")?.opens).toBe("more");
  });
});

describe("sheetOfField", () => {
  it("names the sheet a phone holds an invalid field in, none for the screen's own", () => {
    expect(sheetOfField("date")).toBe("date");
    expect(sheetOfField("description")).toBe("more");
    expect(sheetOfField("tags")).toBe("more");
    expect(sheetOfField("amount")).toBeNull();
    expect(sheetOfField("to")).toBeNull();
    expect(sheetOfField("name")).toBeNull();
  });
});

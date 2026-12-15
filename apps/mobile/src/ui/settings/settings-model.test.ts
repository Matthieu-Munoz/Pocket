// _Réglages_' pure parts (settings.md § Android layout, § Start day,
// § Default account; 09-content § Settings).
import type {
  AccountWithBalance,
  Id,
  IsoDate,
  MonthKey,
  MonthStartRule,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  defaultAccountChoices,
  defaultAccountName,
  serverText,
  startDayChoice,
  startDayFlow,
  startDayPreview,
  startDayRow,
  syncedAtText,
} from "./settings-model";

const NBSP = " ";
const rule = (fromMonth: string, startDay: number): MonthStartRule => ({
  fromMonth: fromMonth as MonthKey,
  startDay,
});
const today = "2026-12-10" as IsoDate;
const fifth = [rule("2026-01", 5)];

describe("startDayRow", () => {
  it("reads the day and the current month's range", () => {
    expect(startDayRow(fifth, today)).toEqual({
      day: 5,
      value: "Le 5 (5 déc. → 4 janv.)",
      spoken: "Début du mois, le 5.",
    });
  });

  it("says 1er for the first", () => {
    expect(startDayRow([rule("2026-01", 1)], today)).toEqual({
      day: 1,
      value: "Le 1er (1er déc. → 31 déc.)",
      spoken: "Début du mois, le 1er.",
    });
  });

  it("shows a pending change from the month it starts", () => {
    // Changed in December: janvier is the transition month, février the first on the 1st.
    const rules = [rule("2026-01", 5), rule("2027-02", 1)];
    expect(startDayRow(rules, today).value).toBe(
      "Le 1er (1er févr. → 28 févr.)",
    );
    expect(startDayRow(rules, today).day).toBe(1);
  });
});

describe("startDayPreview", () => {
  it("names the transition month, live and in the dialog", () => {
    expect(startDayPreview(fifth, today, 1)).toEqual({
      changes: true,
      sentence: "Janvier ira du 5 janvier au 31 janvier.",
      dialogBody:
        "Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er.",
    });
  });

  it("spans two months when the new day comes later", () => {
    const p = startDayPreview(fifth, today, 27);
    expect(p.sentence).toBe("Janvier ira du 5 janvier au 26 février.");
    expect(p.dialogBody).toBe(
      "Décembre garde ses dates. Janvier ira du 5 janvier au 26 février, puis chaque mois commencera le 27.",
    );
  });

  it("changes nothing with the day already set", () => {
    const p = startDayPreview(fifth, today, 5);
    expect(p.changes).toBe(false);
    // settings.md § Start day: the seed's sheet reads the current month.
    expect(p.sentence).toBe("Décembre ira du 5 décembre au 4 janvier.");
  });

  it("reads a pending change's first month when its day is picked again", () => {
    // As the row does: février is the first month on the 1st.
    const rules = [rule("2026-01", 5), rule("2027-02", 1)];
    const p = startDayPreview(rules, today, 1);
    expect(p.changes).toBe(false);
    expect(p.sentence).toBe("Février ira du 1er février au 28 février.");
  });

  it("compares with a pending change, not the current month's day", () => {
    const rules = [rule("2026-01", 5), rule("2027-02", 1)];
    expect(startDayPreview(rules, today, 1).changes).toBe(false);
    expect(startDayPreview(rules, today, 5).changes).toBe(true);
  });

  it("works before the month's start day (still the previous budget month)", () => {
    // 3 December falls in novembre (5 nov. → 4 déc.).
    const p = startDayPreview(fifth, "2026-12-03" as IsoDate, 1);
    expect(p.dialogBody).toBe(
      "Novembre garde ses dates. Décembre ira du 5 au 31 décembre, puis chaque mois commencera le 1er.",
    );
  });
});

describe("startDayChoice", () => {
  it("maps a day onto the sheet's three choices", () => {
    expect(startDayChoice(1)).toEqual({ choice: "1", other: 27 });
    expect(startDayChoice(5)).toEqual({ choice: "5", other: 27 });
    expect(startDayChoice(12)).toEqual({ choice: "other", other: 12 });
  });
});

const account = (
  id: string,
  name: string,
  kind: AccountWithBalance["kind"],
  archived = false,
): AccountWithBalance =>
  ({
    id,
    name,
    kind,
    archivedAt: archived ? "2026-11-01T10:00:00.000Z" : null,
    balance: 0,
  }) as unknown as AccountWithBalance;

describe("default account", () => {
  const accounts = [
    account("a", "Compte courant", "current"),
    account("b", "Livret A", "savings"),
    account("c", "Vieux compte", "current", true),
    account("d", "Prêt étudiant", "loan"),
  ];

  it("offers active accounts, never archived ones or loans", () => {
    expect(defaultAccountChoices(accounts)).toEqual([
      { value: "a", label: "Compte courant" },
      { value: "b", label: "Livret A" },
    ]);
  });

  it("reads the default account's name", () => {
    expect(defaultAccountName(accounts, "b" as Id)).toBe("Livret A");
    expect(defaultAccountName(accounts, null)).toBe("");
  });
});

describe("footer", () => {
  it("shows the configured server's host", () => {
    expect(serverText("https://pocket.example.fr")).toBe(
      `Serveur${NBSP}: pocket.example.fr`,
    );
    expect(serverText("http://10.0.2.2:3026")).toBe(
      `Serveur${NBSP}: 10.0.2.2:3026`,
    );
  });

  it("gives the last sync in Paris time", () => {
    expect(syncedAtText("2026-12-10T13:32:00.000Z")).toBe(
      "Synchronisé à 14:32",
    );
    // Summer time.
    expect(syncedAtText("2026-07-10T06:05:00.000Z")).toBe(
      "Synchronisé à 08:05",
    );
  });
});

// The screen's wiring (Phase 6 nit, mobile-settings): the row opens the
// sheet, _Enregistrer_ closes it and asks only when the day changes, the
// dialog's _Annuler_ brings the sheet back as it was, _Changer_ saves.
describe("startDayFlow (the row → the sheet → the dialog → the save)", () => {
  const five = { choice: "5" as const, other: 27 };
  const first = { choice: "1" as const, other: 27 };

  it("the row opens the sheet on the stored day", () => {
    expect(startDayFlow(null, { type: "open", day: 5 })).toEqual({
      stage: { step: "sheet", form: five },
    });
  });

  it("a pick stays on the sheet", () => {
    expect(
      startDayFlow(
        { step: "sheet", form: five },
        { type: "pick", form: first },
      ),
    ).toEqual({ stage: { step: "sheet", form: first } });
  });

  it("_Enregistrer_ with the same day: the sheet closes, nothing asked, nothing saved", () => {
    const saved = startDayFlow(
      { step: "sheet", form: five },
      { type: "save", changes: false },
    );
    // The sheet stays on screen, as it was, while it animates away.
    expect(saved).toEqual({
      stage: { step: "closing", form: five, next: null },
    });
    expect(startDayFlow(saved.stage, { type: "closed" })).toEqual({
      stage: null,
    });
  });

  it("_Enregistrer_ with a new day: once the sheet is closed, the dialog asks", () => {
    const saved = startDayFlow(
      { step: "sheet", form: first },
      { type: "save", changes: true },
    );
    expect(startDayFlow(saved.stage, { type: "closed" })).toEqual({
      stage: { step: "ask", form: first },
    });
  });

  it("the dialog's _Annuler_ brings the sheet back as it was", () => {
    expect(
      startDayFlow({ step: "ask", form: first }, { type: "cancel" }),
    ).toEqual({ stage: { step: "sheet", form: first } });
  });

  it("_Changer_ saves the picked day and closes everything", () => {
    expect(
      startDayFlow(
        { step: "ask", form: { choice: "other", other: 12 } },
        {
          type: "confirm",
        },
      ),
    ).toEqual({ stage: null, save: 12 });
  });

  it("dismissed (drag, back, the scrim): gone, nothing saved", () => {
    expect(
      startDayFlow({ step: "sheet", form: first }, { type: "closed" }),
    ).toEqual({ stage: null });
  });
});

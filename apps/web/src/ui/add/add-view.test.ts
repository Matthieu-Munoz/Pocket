import type { IsoDate, Line } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  type AddData,
  addTitle,
  chipLabel,
  leaveBy,
  likelyByMode,
  lineChips,
  parseSide,
  pickerGroups,
  plannedByLine,
  prefillFor,
  savedMessage,
  savingsLineFor,
  sideOptions,
} from "./add-view";
import { newDraft, selectLine, setAmountText } from "./draft";

const L = exampleIds.lines;
const data: AddData = {
  today: "2026-12-10" as IsoDate,
  rules: exampleWorld.rules,
  groups: exampleWorld.groups,
  lines: exampleWorld.lines,
  overrides: [],
  accounts: exampleWorld.accounts,
  pots: exampleWorld.pots.map((p) => ({ ...p, balance: 0, owedBack: 0 })),
  pendingTransfers: exampleWorld.pendingTransfers,
  defaultAccountId: exampleIds.accounts.compteCourant,
  tags: exampleWorld.tags,
  transactions: exampleWorld.transactions,
};
const ctx = {
  today: data.today,
  rules: data.rules,
  lines: data.lines,
  accounts: data.accounts,
  pots: data.pots,
  defaultAccountId: data.defaultAccountId,
};
const line = (id: string) =>
  exampleWorld.lines.find((l) => l.id === id) as Line;

describe("titles and confirmations (09-content)", () => {
  it("names the operation", () => {
    const d = newDraft(ctx);
    expect(addTitle(d, false)).toBe("Nouvelle dépense");
    expect(addTitle({ ...d, refund: true }, false)).toBe(
      "Nouveau remboursement",
    );
    expect(addTitle({ ...d, type: "income" }, false)).toBe("Nouveau revenu");
    expect(addTitle({ ...d, type: "transfer" }, false)).toBe(
      "Nouveau virement",
    );
    expect(addTitle({ ...d, refund: true }, true)).toBe("Modifier la dépense");
    expect(addTitle({ ...d, type: "income" }, true)).toBe("Modifier le revenu");
    expect(addTitle({ ...d, type: "transfer" }, true)).toBe(
      "Modifier le virement",
    );
  });

  it("says what was saved", () => {
    const d = newDraft(ctx);
    expect(savedMessage(d)).toBe("Dépense enregistrée");
    expect(savedMessage({ ...d, refund: true })).toBe(
      "Remboursement enregistré",
    );
    expect(savedMessage({ ...d, type: "income" })).toBe("Revenu enregistré");
    expect(savedMessage({ ...d, type: "transfer" })).toBe(
      "Virement enregistré",
    );
  });
});

describe("line chips (pocket-components § Line picker)", () => {
  const likely = likelyByMode(data);
  const planned = plannedByLine(data);

  it("expense: Électricité due first with its plan, five chips", () => {
    const chips = lineChips({
      likely: likely.expense,
      selected: null,
      offerUnplanned: false,
      planned,
    });
    expect(chips).toHaveLength(5);
    expect(chips[0]).toMatchObject({
      kind: "line",
      due: true,
      planned: 6800,
    });
    const first = chips[0];
    if (first?.kind !== "line") throw new Error("no line chip");
    expect(first.line.name).toBe("Électricité");
    expect(chipLabel(first, "2026-12-10" as IsoDate, data.today)).toBe(
      "Électricité, à valider aujourd’hui, 68 euros prévus",
    );
  });

  it("a line chosen in the picker takes the fifth place", () => {
    const cadeaux = line(L.cadeaux);
    const top = likely.expense.slice(0, 5).map((l) => l.line.id);
    const pick = top.includes(L.cadeaux) ? line(L.coiffeur) : cadeaux;
    const chips = lineChips({
      likely: likely.expense,
      selected: pick,
      offerUnplanned: false,
      planned,
    });
    expect(chips).toHaveLength(5);
    const fifth = chips[4];
    expect(fifth?.kind === "line" && fifth.line.id).toBe(pick.id);
  });

  it("edit mode with a line: _Hors plan_ first", () => {
    const chips = lineChips({
      likely: likely.expense,
      selected: line(L.courses),
      offerUnplanned: true,
      planned,
    });
    expect(chips[0]).toEqual({ kind: "unplanned" });
  });

  it("income mode: income lines only", () => {
    for (const l of likely.income) expect(l.line.kind).toBe("income");
  });
});

describe("prefill (pocket-components § Amount entry)", () => {
  const likely = likelyByMode(data);
  const planned = plannedByLine(data);
  const chips = lineChips({
    likely: likely.expense,
    selected: null,
    offerUnplanned: false,
    planned,
  });

  it("a due line with no amount waits in pencil; typing replaces it", () => {
    const d = selectLine(newDraft(ctx), L.electricite, ctx);
    expect(prefillFor(d, chips, planned)).toBe(6800);
    expect(prefillFor(setAmountText(d, "7"), chips, planned)).toBeNull();
  });

  it("a spending line has no prefill", () => {
    const d = selectLine(newDraft(ctx), L.courses, ctx);
    expect(prefillFor(d, chips, planned)).toBeNull();
  });
});

describe("transfer to a pot (add.md § Virement mode)", () => {
  it("offers the provision's savings line, not the settled ones", () => {
    expect(savingsLineFor(data, exampleIds.pots.provision)?.line.id).toBe(
      L.provision,
    );
    expect(savingsLineFor(data, exampleIds.pots.voyage)).toBeNull();
  });

  it("lists pots under their account", () => {
    const options = sideOptions(exampleWorld.accounts, exampleWorld.pots);
    const i = options.findIndex(
      (o) => o.value === `account:${exampleIds.accounts.livretA}`,
    );
    expect(options[i + 1]?.value).toBe(`pot:${exampleIds.pots.voyage}`);
    expect(parseSide(options[i + 1]?.value ?? "")).toEqual({
      pot: exampleIds.pots.voyage,
    });
  });
});

describe("the picker (_Toutes les lignes_)", () => {
  it("groups the mode's lines in plan order and searches without accents", () => {
    const all = pickerGroups(data, "expense", "");
    expect(all.length).toBeGreaterThan(3);
    const found = pickerGroups(data, "expense", "electricite");
    expect(found.flatMap((g) => g.lines.map((l) => l.name))).toEqual([
      "Électricité",
    ]);
    expect(pickerGroups(data, "income", "")).toHaveLength(1);
  });
});

describe("leaveBy (add.md § Routes)", () => {
  const origin = "https://pocket.test";
  it("a dialog goes back to the page underneath", () => {
    expect(
      leaveBy({ container: "dialog", referrer: "", origin, canGoBack: true }),
    ).toBe("back");
  });
  it("a page opened from the app goes back", () => {
    expect(
      leaveBy({
        container: "page",
        referrer: `${origin}/activity`,
        origin,
        canGoBack: true,
      }),
    ).toBe("back");
  });
  it("a new tab (nothing to go back to) replaces, even from the app", () => {
    expect(
      leaveBy({
        container: "page",
        referrer: `${origin}/activity`,
        origin,
        canGoBack: false,
      }),
    ).toBe("replace");
    expect(
      leaveBy({ container: "dialog", referrer: "", origin, canGoBack: false }),
    ).toBe("replace");
  });
  it("a page from elsewhere replaces", () => {
    expect(
      leaveBy({
        container: "page",
        referrer: "https://example.org/",
        origin,
        canGoBack: true,
      }),
    ).toBe("replace");
  });
});

import type { IsoDate, MonthKey, Transaction } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { bootstrapFixture, ids, tid } from "@/data/test-fixtures";
import { rowContext } from "./days";
import {
  canEditDetail,
  cubicBezier,
  deletedMessage,
  detailShown,
  findDetail,
  localStamp,
  SWIPE_THRESHOLD,
  swipeCrossing,
  transactionDetail,
} from "./detail";

const b = bootstrapFixture();
const ctx = rowContext(b);
const T = ids.transactions;
const byId = (id: string) => {
  const tx = b.transactions.find((t) => t.id === id);
  if (!tx) throw new Error(`no ${id}`);
  return tx;
};
const like = (id: string, changes: Partial<Transaction>) =>
  ({ ...byId(T.croquettes), id: tid(id), ...changes }) as Transaction;

describe("deletedMessage", () => {
  it("says Dépense supprimée for an expense, Opération supprimée otherwise", () => {
    expect(deletedMessage(byId(T.croquettes))).toBe("Dépense supprimée");
    expect(deletedMessage(byId(T.salaire))).toBe("Opération supprimée");
    expect(deletedMessage(byId(T.virementVoyage))).toBe("Opération supprimée");
    expect(deletedMessage(like("1", { type: "refund" }))).toBe(
      "Opération supprimée",
    );
  });
});

describe("swipe to delete", () => {
  it("crosses the threshold at 40 % of the row's width, end to start only", () => {
    expect(SWIPE_THRESHOLD).toBe(0.4);
    expect(swipeCrossing(-100, -150, 360)).toBe("activate");
    expect(swipeCrossing(-150, -100, 360)).toBe("deactivate");
    expect(swipeCrossing(-150, -160, 360)).toBe(null);
    expect(swipeCrossing(0, 200, 360)).toBe(null);
  });
});

describe("cubicBezier", () => {
  it("reads a token's CSS easing as Reanimated's four control points", () => {
    expect(cubicBezier("cubic-bezier(0.3, 0, 0.8, 0.15)")).toEqual([
      0.3, 0, 0.8, 0.15,
    ]);
  });
});

describe("localStamp", () => {
  it("reads a timestamp in Europe/Paris", () => {
    expect(localStamp("2026-12-08T20:14:00.000Z")).toEqual({
      date: "2026-12-08",
      time: "21:14",
    });
    expect(localStamp("2026-07-01T22:30:00.000Z")).toEqual({
      date: "2026-07-02",
      time: "00:30",
    });
  });
});

describe("transactionDetail", () => {
  it("shows an expense: line, amount, kind and date, read-only rows, when it was added", () => {
    const detail = transactionDetail(byId(T.sortiesResto), ctx);
    expect(detail.title).toBe("Sorties");
    expect(detail.kind).toBe("Dépense, mardi 8 décembre");
    expect(detail.rows).toEqual([
      {
        key: "account",
        icon: "account_balance",
        label: "Compte",
        value: "Compte courant",
      },
      {
        key: "description",
        icon: "notes",
        label: "Description",
        value: "Resto",
      },
      {
        key: "tags",
        icon: "sell",
        label: "Étiquettes",
        value: "Anniversaire Léa",
      },
    ]);
    expect(detail.footer).toBe("Ajoutée le 8 déc. à 21:14");
  });

  it("says when an automatic entry logged itself", () => {
    const detail = transactionDetail(byId(T.loyer), ctx);
    expect(detail.footer).toBe("Enregistrée toute seule le 5 déc.");
  });

  it("a pot payment shows its pending transfer, until it is done (activity.md § Transaction detail)", () => {
    const paid = transactionDetail(byId(T.billetsDeTrain), ctx);
    const repay = b.pendingTransfers.find((p) => p.kind === "potRepay");
    expect(paid.pending).toEqual({
      id: repay?.id,
      text: "180 € à reprendre de la poche Voyage",
      spoken: "180 euros à reprendre de la poche Voyage",
    });
    const done = rowContext({
      ...b,
      pendingTransfers: b.pendingTransfers.map((p) =>
        p.id === repay?.id ? { ...p, doneAt: "2026-12-10T09:00:00.000Z" } : p,
      ),
    });
    expect(transactionDetail(byId(T.billetsDeTrain), done).pending).toBeNull();
    expect(transactionDetail(byId(T.croquettes), ctx).pending).toBeNull();
  });

  it("shows the pot that paid and the month it counts for", () => {
    const paid = transactionDetail(byId(T.billetsDeTrain), ctx);
    expect(paid.rows.map((r) => [r.label, r.value])).toContainEqual([
      "Payée avec",
      "Poche Voyage",
    ]);
    const early = transactionDetail(
      like("2", {
        type: "income",
        lineId: ids.lines.salaire,
        date: "2026-12-04" as IsoDate,
        countsFor: "2026-12" as MonthKey,
      }),
      ctx,
    );
    expect(early.kind).toBe("Revenu, vendredi 4 décembre");
    expect(early.rows.map((r) => [r.label, r.value])).toContainEqual([
      "Compte pour",
      "Décembre",
    ]);
  });

  it("shows a transfer's De and Vers, and the savings line it settles", () => {
    const detail = transactionDetail(byId(T.virementVoyage), ctx);
    expect(detail.title).toBe("Virement vers Voyage");
    expect(detail.kind).toBe("Virement, samedi 5 décembre");
    expect(detail.rows.map((r) => [r.label, r.value])).toEqual([
      ["De", "Compte courant"],
      ["Vers", "Voyage"],
    ]);
    expect(detail.note).toBe("Épargne : Voyage, décembre");
  });

  it("shows Avant Pocket in place of an account", () => {
    const detail = transactionDetail(
      like("3", {
        beforePocket: true,
        lineId: ids.lines.courses,
        description: null,
      }),
      ctx,
    );
    expect(detail.rows).toEqual([
      {
        key: "account",
        icon: "history",
        label: "Compte",
        value: "Avant Pocket",
      },
    ]);
  });
});

describe("a named expense's detail (activity.md § Transaction detail)", () => {
  const named = (changes: Partial<Transaction>) =>
    like("80", {
      lineId: null,
      description: null,
      tags: [],
      date: "2026-12-08" as IsoDate,
      name: "Pharmacie",
      emoji: "💊",
      ...changes,
    });

  it("no line: its name as the title, its emoji in the avatar, Dépense hors plan", () => {
    const detail = transactionDetail(named({}), ctx);
    expect(detail.title).toBe("Pharmacie");
    expect(detail.avatar).toEqual({ kind: "unplanned", emoji: "💊" });
    expect(detail.kind).toBe("Dépense hors plan, mardi 8 décembre");
    expect(detail.rows.map((r) => r.key)).toEqual(["account"]);
  });

  it("a refund: Remboursement hors plan", () => {
    const detail = transactionDetail(named({ type: "refund" }), ctx);
    expect(detail.kind).toBe("Remboursement hors plan, mardi 8 décembre");
  });

  it("an unnamed one is unchanged: Hors plan, Dépense", () => {
    const detail = transactionDetail(named({ name: null, emoji: null }), ctx);
    expect(detail.title).toBe("Hors plan");
    expect(detail.kind).toBe("Dépense, mardi 8 décembre");
    const emojiOnly = transactionDetail(named({ name: null }), ctx);
    expect(emojiOnly.avatar).toEqual({ kind: "unplanned", emoji: "💊" });
    expect(emojiOnly.kind).toBe("Dépense, mardi 8 décembre");
  });

  it("with a line: its name as the title, its emoji in the group's circle, a read-only row Ligne (quick add)", () => {
    const detail = transactionDetail(
      named({
        lineId: ids.lines.courses,
        description: "Pour Léa",
        name: "Carrefour",
        emoji: "🛒",
      }),
      ctx,
    );
    expect(detail.title).toBe("Carrefour");
    expect(detail.avatar).toMatchObject({ kind: "group", emoji: "🛒" });
    expect(detail.kind).toBe("Dépense, mardi 8 décembre");
    expect(detail.rows.map((r) => r.key)).toEqual([
      "line",
      "account",
      "description",
    ]);
    expect(detail.rows[0]).toEqual({
      key: "line",
      icon: "label",
      label: "Ligne",
      value: "Courses",
    });
  });

  it("an old row with a line and no name: the line's title, no Ligne row", () => {
    const detail = transactionDetail(byId(T.croquettes), ctx);
    expect(detail.title).toBe("Animaux");
    expect(detail.rows.map((r) => r.key)).not.toContain("line");
    expect(detail.avatar).toMatchObject({ kind: "group", emoji: null });
  });

  it("a named income with no line keeps Revenu (names on income, K1)", () => {
    const detail = transactionDetail(
      named({ type: "income", name: "Vinted", emoji: "👕" }),
      ctx,
    );
    expect(detail.title).toBe("Vinted");
    expect(detail.avatar).toEqual({ kind: "unplanned", emoji: "👕" });
    expect(detail.kind).toBe("Revenu, mardi 8 décembre");
  });
});

describe("edit only what Add can edit (U2)", () => {
  it("an adjustment has no Modifier and no tap-to-edit (Correct balance, Phase 4)", () => {
    const adjustment = like("adj", { type: "adjustment", lineId: null });
    expect(canEditDetail(adjustment, false)).toBe(false);
  });

  it("a row fetched from a month older than the cache isn't edited in Add", () => {
    // Add reads the cache only, and the phone's balances can't count an
    // edit to a row they don't hold.
    expect(canEditDetail(byId(T.croquettes), true)).toBe(false);
  });

  it("a cached expense, income or transfer opens Add", () => {
    expect(canEditDetail(byId(T.croquettes), false)).toBe(true);
    expect(canEditDetail(byId(T.salaire), false)).toBe(true);
    expect(canEditDetail(byId(T.virementVoyage), false)).toBe(true);
  });
});

describe("findDetail", () => {
  const old = like("old", { date: "2025-06-10" as IsoDate });
  const lookup = (id: string) => (id === old.id ? old : undefined);
  it("the cache first, then the fetched older months", () => {
    expect(findDetail(T.croquettes, b.transactions, lookup)).toEqual({
      tx: byId(T.croquettes),
      fetched: false,
    });
    expect(findDetail(old.id, b.transactions, lookup)).toEqual({
      tx: old,
      fetched: true,
    });
    expect(findDetail(tid("none"), b.transactions, lookup)).toBeNull();
  });
});

describe("a failed delete opens its note (fix round)", () => {
  const deleted = {
    ...byId(T.croquettes),
    deletedAt: "2026-12-10T09:00:00.000Z",
  } as Transaction;
  it("a deleted row whose delete failed is shown, with its note", () => {
    expect(detailShown(deleted, "failed")).toBe(true);
  });
  it("a deleted row otherwise is gone (Cet élément n’existe plus)", () => {
    expect(detailShown(deleted, "queued")).toBe(false);
    expect(detailShown(deleted, undefined)).toBe(false);
  });
  it("a live row is shown", () => {
    expect(detailShown(byId(T.croquettes), undefined)).toBe(true);
  });
  it("a deleted row isn't edited", () => {
    expect(canEditDetail(deleted, false)).toBe(false);
  });
});

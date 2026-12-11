import type { BootstrapResponse } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { accountsFrom } from "@/data/accounts-data";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, date, ids, month, tid } from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import { themeFor } from "../theme-map";
import {
  comptesModel,
  expenseName,
  POT_TILE_TONES,
  toneColor,
} from "./comptes-model";

// Comptes on the seed (Phase 4 plan, seed figures; accounts.md § Android
// layout), Thursday 10 December 2026.
const TODAY = date("2026-12-10");
/** French typography's spaces as plain ones: the wording itself is tested in @pocket/shared. */
const plain = (s: string | null | undefined) =>
  s?.replace(/[  ]/g, " ") ?? null;

/** The seed as the lane database holds it: Ordinateur's instalments too (the test bootstrap leaves them out). */
function withOrdinateur(b: BootstrapResponse) {
  const line = W.lines.find((l) => l.id === ids.lines.ordinateur);
  if (line) b.lines.push(line);
  b.transactions.push(
    ...W.transactions.filter((t) => t.lineId === ids.lines.ordinateur),
  );
}

function local(change?: (b: BootstrapResponse) => void): LocalData {
  const b = bootstrapFixture();
  withOrdinateur(b);
  change?.(b);
  return applyQueue(b, emptyQueue());
}

function model(data: LocalData = local(), online = true) {
  return comptesModel(data, accountsFrom(data, online), TODAY);
}

describe("comptesModel on the seed", () => {
  it("_Virements à faire_: Billets de train's 180 € from Voyage", () => {
    const m = model();
    expect(m.pending).toHaveLength(1);
    const [row] = m.pending;
    expect(row?.id).toBe(ids.pendingTransfers.voyageBilletsDeTrain);
    expect(plain(row?.view.amount)).toBe("180 €");
    expect(row?.view.direction).toBe(
      "De la poche Voyage vers le compte courant",
    );
    expect(plain(row?.view.age)).toBe("Depuis le 1er déc.");
    expect(row?.view.origin).toBe("Billets de train");
    // The source's avatar: the pot, in its savings line's group.
    expect(row?.avatar).toEqual({
      kind: "pot",
      icon: expect.any(String),
      color: expect.any(String),
    });
    // Round 2, item 9: → the destination's avatar, the direction as title,
    // the why from the expense: its name, description (here) or line.
    expect(row?.target).toEqual({ kind: "account", icon: "account_balance" });
    expect(row?.view.heading).toBe("Poche Voyage vers Compte courant");
    expect(plain(row?.view.why)).toBe(
      "Pour Billets de train, payé avec la poche · depuis le 1er déc.",
    );
    expect(row?.view.ignoredMessage).toBe(
      "Virement ignoré. Billets de train compte dans novembre.",
    );
  });

  it("the why's name: the expense's name, else its description, else its line, else only the age", () => {
    const why = (name: string | null, description: string | null) =>
      plain(
        model(
          local((b) => {
            const tx = b.transactions.find(
              (t) => t.id === ids.transactions.billetsDeTrain,
            );
            if (!tx) return;
            tx.lineId = ids.lines.sorties;
            tx.name = name;
            tx.description = description;
          }),
        ).pending[0]?.view.why,
      );
    expect(why("Pizza", "Chez Luigi")).toBe(
      "Pour Pizza, payé avec la poche · depuis le 1er déc.",
    );
    expect(why(null, "Chez Luigi")).toBe(
      "Pour Chez Luigi, payé avec la poche · depuis le 1er déc.",
    );
    expect(why(null, null)).toBe(
      "Pour Sorties, payé avec la poche · depuis le 1er déc.",
    );
    // The expense not on the phone (an older month): the age alone.
    const gone = model(
      local((b) => {
        b.transactions = b.transactions.filter(
          (t) => t.id !== ids.transactions.billetsDeTrain,
        );
      }),
    ).pending[0];
    expect(plain(gone?.view.why)).toBe("Depuis le 1er déc.");
    expect(gone?.view.ignoredMessage).toBe(
      "Virement ignoré. Hors plan compte dans novembre.",
    );
  });

  it("a close's leftover into a pot (Phase 5 data): the account, then the pot", () => {
    const m = model(
      local((b) => {
        b.pendingTransfers.push({
          ...b.pendingTransfers[0],
          id: tid(9002),
          kind: "leftoverToPot",
          fromAccountId: ids.accounts.compteCourant,
          fromPotId: null,
          toAccountId: ids.accounts.livretA,
          toPotId: ids.pots.voyage,
          amount: 12640,
          sourceTransactionId: null,
          sourceMonth: month("2026-11"),
          createdAt: "2026-12-05T09:00:00.000Z",
        } as BootstrapResponse["pendingTransfers"][number]);
      }),
    );
    const row = m.pending.find((p) => p.pending.kind === "leftoverToPot");
    expect(row?.avatar).toEqual({ kind: "account", icon: "account_balance" });
    expect(row?.target).toMatchObject({ kind: "pot" });
    expect(row?.view.heading).toBe("Compte courant vers Poche Voyage");
    expect(plain(row?.view.why)).toBe(
      "Reste de novembre, mis de côté à la clôture · depuis le 5 déc.",
    );
  });

  it("_Comptes_: the four accounts with their meta and balance", () => {
    const m = model();
    expect(m.accounts.map((a) => a.view.name)).toEqual([
      "Compte courant",
      "Livret A",
      "Carte titres-restaurant",
      "Espèces",
    ]);
    const [cc, livret] = m.accounts;
    expect(cc?.view.meta).toBe("Compte courant, par défaut");
    expect(plain(cc?.view.balance)).toBe("1 482,35 €");
    expect(cc?.icon).toBe("account_balance");
    expect(livret?.view.meta).toBe("Compte épargne, 3 poches");
    expect(plain(livret?.view.balance)).toBe("6 200,00 €");
    expect(livret?.icon).toBe("savings");
  });

  it("_Poches_: Voyage, Épargne générale, Provision as the design shows them", () => {
    const m = model();
    expect(m.pots.map((p) => p.view.name)).toEqual([
      "Voyage",
      "Épargne générale",
      "Provision assurance auto",
    ]);
    const [voyage, epargne, provision] = m.pots;
    expect(plain(voyage?.view.target)).toBe(
      "1 800,00 € sur 3 000 € (objectif juin)",
    );
    expect(plain(voyage?.view.projection?.text)).toBe(
      "200 € par mois, à ce rythme 2 820 € en juin",
    );
    expect(plain(voyage?.view.pending)).toBe("180 € à reprendre");
    expect(voyage?.view.bar).toEqual({
      fill: 162000,
      owed: 18000,
      track: 300000,
    });
    expect(voyage?.view.account).toBe("Livret A");
    expect(epargne?.view.bar).toBeNull();
    expect(plain(epargne?.view.projection?.text)).toBe("100 € par mois");
    expect(plain(provision?.view.target)).toBe(
      "116,68 € sur 350 € (prélevé en juillet)",
    );
    expect(plain(provision?.view.projection?.text)).toBe("29,17 € par mois");
  });

  it("_Prêts_: the two loans, then Ordinateur's instalments", () => {
    const m = model();
    expect(m.showLoans).toBe(true);
    expect(m.loans.map((l) => l.kind)).toEqual(["loan", "loan", "instalment"]);
    const [auto, etudiant, ordinateur] = m.loans;
    if (auto?.kind !== "loan" || etudiant?.kind !== "loan")
      throw new Error("loans first");
    expect(plain(auto.view.meta)).toBe("216 € par mois, fin en mars 2028");
    expect(plain(auto.view.remaining)).toBe("3 240,00 €");
    expect(auto.view.count).toBe("33 paiements sur 48");
    expect(auto.view.bar).toEqual({ made: 33, total: 48 });
    expect(plain(etudiant.view.meta)).toBe(
      "95 € par mois, fin en décembre 2027",
    );
    expect(plain(etudiant.view.remaining)).toBe("1 235,00 €");
    expect(etudiant.view.count).toBe("23 paiements sur 36");
    if (ordinateur?.kind !== "instalment") throw new Error("instalment last");
    expect(plain(ordinateur.view.title)).toBe("Ordinateur : 2 paiements sur 4");
    expect(plain(ordinateur.view.paid)).toBe("Déjà payé 600,00 €");
    expect(plain(ordinateur.view.toPay)).toBe("Reste à payer 600 €");
    expect(ordinateur.view.last).toBe("Dernier paiement en février");
  });

  it("the overflow has _Comptes archivés_; the badge counts one transfer", () => {
    const m = model();
    expect(m.menu).toEqual(["archived"]);
    expect(m.badge.count).toBe(1);
    expect(m.badge.spoken).toBe("Comptes, 1 virement à faire");
  });
});

describe("comptesModel's states (accounts.md § States)", () => {
  it("no loans: _Prêts_ hidden, _Ajouter un prêt_ moves to the overflow", () => {
    const m = model(
      local((b) => {
        b.accounts = b.accounts.filter((a) => a.kind !== "loan");
        b.lines = b.lines.filter(
          (l) => l.loanAccountId === null && l.instalmentCount === null,
        );
      }),
    );
    expect(m.showLoans).toBe(false);
    expect(m.loans).toEqual([]);
    expect(m.menu).toEqual(["archived", "addLoan"]);
  });

  it("no pots: an empty list (the screen shows _Pas encore de poche_)", () => {
    const m = model(
      local((b) => {
        b.pots = [];
      }),
    );
    expect(m.pots).toEqual([]);
  });

  it("no pending transfer: no _Virements à faire_, no badge", () => {
    const m = model(
      local((b) => {
        b.pendingTransfers = [];
      }),
    );
    expect(m.pending).toEqual([]);
    expect(m.badge).toEqual({ count: 0, label: null, spoken: null });
  });

  it("an archived account and its pots leave the list", () => {
    const m = model(
      local((b) => {
        b.accounts = b.accounts.map((a) =>
          a.id === ids.accounts.especes
            ? { ...a, archivedAt: "2026-12-01T10:00:00.000Z" }
            : a,
        );
      }),
    );
    expect(m.accounts.map((a) => a.view.name)).not.toContain("Espèces");
  });

  it("before setup chose a start day, months start on the 1st", () => {
    const m = model(
      local((b) => {
        b.rules = [];
      }),
    );
    expect(m.current).toBe("2026-12");
    expect(m.pots).toHaveLength(3);
  });
});

describe("pot tile tones", () => {
  // Phase 4 Global Constraints: pencil for planned and pending, _à reprendre_
  // included; ink for real. The tile draws its parts in these.
  it.each(["light", "dark"] as const)(
    "%s: _à reprendre_ in pencil, the balance in ink",
    (scheme) => {
      const theme = themeFor(scheme);
      expect(toneColor(theme, POT_TILE_TONES.pending)).toBe(
        theme.pocket.pencil,
      );
      expect(toneColor(theme, POT_TILE_TONES.balance)).toBe(theme.pocket.ink);
      expect(toneColor(theme, POT_TILE_TONES.account)).toBe(
        theme.colors.onSurfaceVariant,
      );
    },
  );
});

describe("expenseName (owner round, item 4)", () => {
  const b = bootstrapFixture();
  const base = b.transactions.find((t) => t.type === "expense");
  const line = b.lines[0];
  if (!base || !line) throw new Error("fixture");
  const lines = new Map([[line.id, line]]);
  const tx = (over: Partial<typeof base>) => ({ ...base, ...over });

  it("its description, else its line, else its own name, else none", () => {
    expect(
      expenseName(
        tx({ description: "De garde", lineId: line.id, name: "Pharmacie" }),
        lines,
      ),
    ).toBe("De garde");
    expect(
      expenseName(
        tx({ description: null, lineId: line.id, name: "Pharmacie" }),
        lines,
      ),
    ).toBe(line.name);
    expect(
      expenseName(
        tx({ description: null, lineId: null, name: "Pharmacie" }),
        lines,
      ),
    ).toBe("Pharmacie");
    expect(
      expenseName(tx({ description: null, lineId: null, name: null }), lines),
    ).toBeNull();
  });
});

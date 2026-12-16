import type { BootstrapResponse, Id } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { accountsFrom } from "@/data/accounts-data";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, date, ids } from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import { themeFor } from "../theme-map";
import {
  currentInput,
  expenseName,
  inAccount,
  nestedAccountRows,
  POT_TILE_TONES,
  pendingItem,
  toneColor,
} from "./comptes-model";

const TODAY = date("2026-12-10");
/** French typography's spaces as plain ones: the wording itself is tested in @pocket/shared. */
const plain = (s: string | null | undefined) =>
  s?.replace(/[  ]/g, " ") ?? null;

function local(change?: (b: BootstrapResponse) => void): LocalData {
  const b = bootstrapFixture();
  change?.(b);
  return applyQueue(b, emptyQueue());
}

function rows(data: LocalData = local()) {
  return nestedAccountRows(data, accountsFrom(data, true), TODAY);
}

it("supplies setup's nested rows independently of the loans and transfers lists", () => {
  const data = local();
  const { accounts, pots } = accountsFrom(data, true);
  const rows = nestedAccountRows(data, { accounts, pots }, TODAY);
  const savings = rows.find((row) => row.id === ids.accounts.livretA);
  expect(savings?.inAccount?.pots.map((p) => p.pot.id)).toEqual(
    pots.filter((p) => p.accountId === ids.accounts.livretA).map((p) => p.id),
  );
  expect(savings?.inAccount?.unassigned?.cents).toBe(20332);
  expect(plain(savings?.inAccount?.pots[0]?.view.pending)).toBe(
    "180 € à reprendre",
  );
});

describe("Home's message after ignoring a transfer", () => {
  function pending(data: LocalData = local()) {
    const { current } = currentInput(data, TODAY);
    return accountsFrom(data, true).pending.map((p) =>
      pendingItem(p, data, current),
    );
  }

  it("names the expense and month for Billets de train", () => {
    const [row] = pending();
    expect(row?.view.ignoredMessage).toBe(
      "Virement ignoré. Billets de train compte dans novembre.",
    );
  });

  it("the why's name: the expense's name, else its description, else its line, else only the age", () => {
    const why = (name: string | null, description: string | null) =>
      plain(
        pending(
          local((b) => {
            const tx = b.transactions.find(
              (t) => t.id === ids.transactions.billetsDeTrain,
            );
            if (!tx) return;
            tx.lineId = ids.lines.sorties;
            tx.name = name;
            tx.description = description;
          }),
        )[0]?.view.why,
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
    const gone = pending(
      local((b) => {
        b.transactions = b.transactions.filter(
          (t) => t.id !== ids.transactions.billetsDeTrain,
        );
      }),
    )[0];
    expect(plain(gone?.view.why)).toBe("Depuis le 1er déc.");
    expect(gone?.view.ignoredMessage).toBe(
      "Virement ignoré. Hors plan compte dans novembre.",
    );
  });
});

describe("setup's nested rows", () => {
  it("_Comptes_: the four accounts with their meta and balance", () => {
    const accounts = rows();
    expect(accounts.map((a) => a.view.name)).toEqual([
      "Compte courant",
      "Livret A",
      "Carte titres-restaurant",
      "Espèces",
    ]);
    const [cc, livret, titres, especes] = accounts;
    // The type isn't said again when it's the name (S8).
    expect(cc?.view.meta).toBe("par défaut");
    expect(titres?.view.meta).toBeNull();
    expect(especes?.view.meta).toBeNull();
    expect(plain(cc?.view.balance)).toBe("1 482,35 €");
    expect(cc?.icon).toBe("account_balance");
    expect(livret?.view.meta).toBe("Compte épargne, 3 poches");
    expect(plain(livret?.view.balance)).toBe("6 200,00 €");
    expect(livret?.icon).toBe("savings");
  });

  it("Livret A holds its pots, nested in their order, then _Sans poche_ (accounts.md, A1)", () => {
    const accounts = rows();
    const livret = accounts.find((a) => a.id === ids.accounts.livretA);
    const nested = livret?.inAccount;
    expect(nested?.pots.map((p) => p.view.name)).toEqual([
      "Voyage",
      "Épargne générale",
      "Provision assurance auto",
    ]);
    expect(plain(nested?.unassigned?.balance)).toBe("203,32 €");
    expect(nested?.unassigned?.label).toBe("Sans poche");
    expect(nested?.unassigned?.spoken).toBe("Sans poche, 203 euros 32.");
    // The parts add up to the account: 1 800 + 4 080 + 116,68 + 203,32.
    const parts =
      (nested?.pots ?? []).reduce((sum, p) => sum + p.pot.balance, 0) +
      (nested?.unassigned?.cents ?? 0);
    expect(parts).toBe(livret?.account.balance);
    expect(parts).toBe(620000);
    // The other accounts hold no pot: no nested rows.
    expect(
      accounts.filter((a) => a.inAccount !== null).map((a) => a.view.name),
    ).toEqual(["Livret A"]);
  });

  it("a nested pot keeps the tile's bar and lines, and says its account", () => {
    const nested = rows().find((a) => a.id === ids.accounts.livretA)?.inAccount;
    const [voyage, epargne, provision] = nested?.pots ?? [];
    expect(plain(voyage?.view.balance)).toBe("1 800,00 €");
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
    expect(plain(voyage?.spoken)).toBe(
      "Poche Voyage, dans Livret A, 1800 euros, objectif 3000 euros en juin, 200 euros par mois prévus, à ce rythme 2820 euros en juin. 180 euros à reprendre.",
    );
    expect(epargne?.view.bar).toBeNull();
    expect(plain(epargne?.view.projection?.text)).toBe("100 € par mois");
    expect(plain(provision?.view.target)).toBe(
      "116,68 € sur 350 € (objectif juillet)",
    );
    expect(plain(provision?.view.projection?.text)).toBe("29,17 € par mois");
  });

  it("_Sans poche_ only when the account holds money outside its pots", () => {
    const accounts = rows(
      local((b) => {
        // Épargne générale now holds Livret A's last 203,32 €.
        b.pots = b.pots.map((p) =>
          p.id === ids.pots.epargneGenerale
            ? {
                ...p,
                startingBalance: p.startingBalance + 20332,
                balance: p.balance + 20332,
              }
            : p,
        );
      }),
    );
    const nested = accounts.find(
      (a) => a.id === ids.accounts.livretA,
    )?.inAccount;
    expect(nested?.pots).toHaveLength(3);
    expect(nested?.unassigned).toBeNull();
  });

  it("pots holding more than Livret A: the sentence, never a negative figure (audit item 14)", () => {
    const accounts = rows(
      local((b) => {
        // Épargne générale holds 20 € more than Livret A has outside its pots.
        b.pots = b.pots.map((p) =>
          p.id === ids.pots.epargneGenerale
            ? {
                ...p,
                startingBalance: p.startingBalance + 20332 + 2000,
                balance: p.balance + 20332 + 2000,
              }
            : p,
        );
      }),
    );
    const unassigned = accounts.find((a) => a.id === ids.accounts.livretA)
      ?.inAccount?.unassigned;
    expect(unassigned?.cents).toBe(-2000);
    expect(unassigned?.balance).toBeNull();
    expect(plain(unassigned?.label)).toBe(
      "Les poches dépassent le solde de 20 €.",
    );
    // Spoken in words, no € nor narrow space (MP-P4).
    expect(unassigned?.spoken).toBe(
      "Les poches dépassent le solde de 20 euros.",
    );
  });

  it("no pots: no nested rows", () => {
    const accounts = rows(
      local((b) => {
        b.pots = [];
      }),
    );
    expect(accounts.every((a) => a.inAccount === null)).toBe(true);
  });

  it("an archived account and its pots leave the list", () => {
    const accounts = rows(
      local((b) => {
        b.accounts = b.accounts.map((a) =>
          a.id === ids.accounts.especes
            ? { ...a, archivedAt: "2026-12-01T10:00:00.000Z" }
            : a,
        );
      }),
    );
    expect(accounts.map((a) => a.view.name)).not.toContain("Espèces");
  });

  it("before setup chose a start day, months start on the 1st", () => {
    const accounts = rows(
      local((b) => {
        b.rules = [];
      }),
    );
    expect(
      accounts.find((a) => a.id === ids.accounts.livretA)?.inAccount?.pots,
    ).toHaveLength(3);
  });
});

describe("inAccount (setup nesting)", () => {
  const pot = (id: string, accountId: string, balance: number) => ({
    id: id as Id,
    accountId: accountId as Id,
    balance,
  });
  it("a savings account's pots in the given order, and what is outside them", () => {
    const pots = [
      pot("a", "livret", 1000),
      pot("b", "other", 500),
      pot("c", "livret", 2000),
    ];
    expect(
      inAccount({ id: "livret" as Id, kind: "savings", balance: 3500 }, pots),
    ).toEqual({ pots: [pots[0], pots[2]], unassigned: 500 });
  });
  it("null for a savings account with no pot, and for any other kind", () => {
    expect(
      inAccount({ id: "livret" as Id, kind: "savings", balance: 3500 }, []),
    ).toBeNull();
    expect(
      inAccount({ id: "cc" as Id, kind: "current", balance: 3500 }, [
        pot("a", "cc", 100),
      ]),
    ).toBeNull();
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

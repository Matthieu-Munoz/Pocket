import {
  accountsBundle,
  type CommandInput,
  type LocalState,
  transferStart,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Run } from "@/ui/plan/local-data";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { AccountSheets } from "./account-sheet";
import {
  type AccountSheetRequest,
  amountKey,
  readSheet,
  saveSheet,
} from "./account-sheet-model";
import { type SheetWriter, saveOnce, savePending } from "./pending-write";

let store: TestStore;
const main = X.accounts.compteCourant;
const bank = X.accounts.livretA;
const pending = X.pendingTransfers.voyageBilletsDeTrain;
const pot = X.pots.voyage;
const today = W.today;

vi.mock("@/lib/latest-store", () => ({
  useLatestStore: () => () => ({ state: store.state }),
}));
vi.mock("@/ui/plan/local-data", () => ({
  useLocalToday: () => today,
  useRun: () => (cmd: CommandInput) => Promise.resolve(store.ok(cmd)),
  useLoadedBundle: (read: (state: LocalState) => unknown) => read(store.state),
}));

beforeEach(() => {
  store = new TestStore(W, today);
});

function environment() {
  const submitted: CommandInput[] = [];
  const notices: { message: string; undo?: () => Promise<void> }[] = [];
  const writer: SheetWriter = {
    latest: () => store.state,
    ignore: async (cmd) => {
      submitted.push(cmd);
      store.ok(cmd);
    },
    today,
    run: (async (cmd: CommandInput) => {
      submitted.push(cmd);
      return store.ok(cmd);
    }) as Run,
    show: (message, undo) => notices.push({ message, undo }),
  };
  return { writer, submitted, notices };
}
function render(sheet: AccountSheetRequest) {
  return renderToStaticMarkup(
    <SnackbarProvider>
      <AccountSheets sheet={sheet} onClose={() => {}} onPending={vi.fn()} />
    </SnackbarProvider>,
  );
}
function draft() {
  const draft = transferStart(accountsBundle(store.state, { today }), {
    kind: "pot",
    id: pot,
  });
  if (!draft) throw Error("missing transfer");
  return draft;
}

describe("Comptes sheets", () => {
  it("uses the bank balance in a native dialog, labels the keyboard and keeps local writes available offline", () => {
    const html = render({ kind: "correct", id: main });
    expect(html).toContain("<dialog");
    for (const text of [
      "Solde à ta banque",
      "Montant en euros",
      "1482,35",
      "Le même que dans Pocket",
      "C’est le bon",
      "Fermer",
      "Effacer",
      "Virgule",
      "Changer de signe",
    ])
      expect(html).toContain(text);
    expect(html).not.toContain("data-writes");
    expect(render({ kind: "correct", id: X.accounts.pretAuto })).toContain(
      "Reste à payer affiché par ta banque",
    );
  });
  it("clears or replaces a prefill and supports negative bank amounts and French decimals", () => {
    expect(amountKey("1482,35", "1", true)).toBe("1");
    expect(amountKey("1482,35", "back", true)).toBe("");
    expect(amountKey("", "sign", true)).toBe("−");
    expect(amountKey("−", ",", false)).toBe("−0,");
    expect(amountKey("12,10", "3", false)).toBe("12,10");
    expect(amountKey("12,10", "back", false)).toBe("12,1");
    expect(amountKey("1,1", ",", false)).toBe("1,1");
  });
  it("keeps an edited bank figure after sync, leaves a cleared field empty, saves an unchanged figure and undoes only real adjustments", async () => {
    const { writer, submitted, notices } = environment();
    const sheet = { kind: "correct", id: main } as const;
    const id = store.ctx.newId();
    const read = (raw?: string) =>
      readSheet(store.state, today, id, sheet, raw);
    expect(read("")).toMatchObject({ raw: "", command: null });
    expect(read("−12,45")).toMatchObject({
      command: { body: { balance: -1245 } },
    });
    await saveSheet(writer, id, sheet, "1482,35", "submit");
    expect(submitted).toEqual([
      { type: "account.correct", id: main, body: { balance: 148235 } },
    ]);
    expect(notices[0]).toEqual({ message: "Solde vérifié" });
    expect(store.get("account", main)?.checkedOn).toBe(today);
    store.ok({ type: "account.correct", id: main, body: { balance: 148000 } });
    expect(read()).toMatchObject({ raw: "1480" });
    expect(read("1481")).toMatchObject({
      raw: "1481",
      hint: "Ajustement de +1,00 €, hors budget",
    });
    await saveSheet(writer, id, sheet, "1481", "submit");
    expect(notices[1].message).toContain("+1,00");
    await notices[1].undo?.();
    expect(read()).toMatchObject({ raw: "1480" });
  });

  it("locks a write until it settles and allows a refused draft to be retried", async () => {
    const { writer, submitted, notices } = environment();
    const attempts = saveOnce();
    const id = store.ctx.newId();
    const sheet = { kind: "allocate", id: bank } as const;
    const write = () => saveSheet(writer, id, sheet, "20,15", pot);
    const barrier = Promise.withResolvers<void>();
    const refused = vi.fn(() => barrier.promise);
    const first = attempts("sheet", refused);
    const second = attempts("sheet", write);
    expect(refused).toHaveBeenCalledOnce();
    expect(notices).toEqual([]);
    expect(submitted).toEqual([]);
    barrier.reject(Error("refused"));
    await expect(first).rejects.toThrow("refused");
    await expect(second).rejects.toThrow("refused");
    await attempts("sheet", write);
    expect(submitted).toMatchObject([
      {
        type: "transaction.upsert",
        id,
        body: {
          amount: 2015,
          date: today,
          accountId: bank,
          toAccountId: bank,
          potId: null,
          toPotId: pot,
        },
      },
    ]);
    expect(notices[0].message).toBe("20,15 € dans Voyage");
    await notices[0].undo?.();
    expect(store.get("transaction", id)).toBeNull();
  });
  it("preserves input through a rejected save and locks every sheet while a write is pending", async () => {
    const { writer, submitted, notices } = environment();
    const sheet = { kind: "transfer", draft: draft() } as const;
    const id = store.ctx.newId();
    const barrier = Promise.withResolvers<void>();
    const fail = vi.fn(() => barrier.promise);
    const attempt = saveOnce();
    const send = () =>
      saveSheet({ ...writer, run: fail as Run }, id, sheet, "19,08", "submit");
    const result = attempt("transfer", send);
    const another = attempt("transfer", send);
    expect(fail).toHaveBeenCalledOnce();
    expect(notices).toEqual([]);
    barrier.reject(Error("refusal"));
    await expect(result).rejects.toThrow("refusal");
    await expect(another).rejects.toThrow("refusal");
    expect(readSheet(store.state, today, id, sheet, "19,08")).toMatchObject({
      raw: "19,08",
      preview: { ok: true },
    });
    await attempt("transfer", () =>
      saveSheet(writer, id, sheet, "19,08", "submit"),
    );
    expect(submitted).toMatchObject([
      { type: "transaction.upsert", id, body: { amount: 1908 } },
    ]);
    expect(readSheet(store.state, today, id, sheet, "19,08")).toMatchObject({
      kind: "gone",
    });
  });
  it("keeps an incomplete sign quiet and never saves it as a balance", () => {
    const sheet = { kind: "correct", id: main } as const;
    expect(
      readSheet(store.state, today, store.ctx.newId(), sheet, "−"),
    ).toMatchObject({ error: null, command: null });
  });
  it("rechecks every pot and the latest loose amount before saving", async () => {
    const { writer, submitted } = environment();
    const id = store.ctx.newId();
    const sheet = { kind: "allocate", id: bank } as const;
    expect(render(sheet)).toContain("Rien à faire à ta banque");
    expect(readSheet(store.state, today, id, sheet)).toMatchObject({
      raw: "203,32",
    });
    store.ok({ type: "account.correct", id: bank, body: { balance: 600000 } });
    expect(readSheet(store.state, today, id, sheet, "20")).toMatchObject({
      raw: "20",
      hint: "Il n’y a que 3,32 € à ranger",
    });
    await expect(saveSheet(writer, id, sheet, "20", pot)).rejects.toThrow(
      "3,32",
    );
    store.put("pot", { ...store.get("pot", pot), archivedAt: store.ctx.now });
    await expect(saveSheet(writer, id, sheet, "2", pot)).rejects.toThrow(
      "poche",
    );
    expect(submitted).toEqual([]);
  });
  it("keeps the warning reminder separate, checks endpoints again and never overwrites a submitted transaction", async () => {
    const { writer, submitted, notices } = environment();
    const id = store.ctx.newId();
    const sheet = { kind: "transfer", draft: draft() } as const;
    const html = render(sheet);
    for (const label of [
      "Virement",
      "Noter le virement",
      "De",
      "Vers",
      "Poche Voyage",
    ])
      expect(html).toContain(label);
    expect(html).not.toContain("Fais-le à ta banque");
    // The kit's pick rows (WS-03): _De_ and _Vers_ in its short name column.
    for (const label of ["De", "Vers"])
      expect(html).toMatch(
        new RegExp(
          `<label class="obj-pick[^"]*" data-short="true"><span>${label}</span><select`,
        ),
      );
    const warning = {
      ...sheet,
      draft: { ...sheet.draft, origin: "warning" as const, amount: 5000 },
    };
    expect(render(warning)).toContain("Fais-le à ta banque, puis note-le ici.");
    expect(render(warning)).toContain("Compte courant au 4 janvier");
    await saveSheet(writer, id, warning, "50", "submit");
    expect(submitted).toMatchObject([
      { id, type: "transaction.upsert", body: { amount: 5000, date: today } },
    ]);
    await expect(
      saveSheet(writer, id, warning, "40", "submit"),
    ).rejects.toThrow();
    expect(submitted).toHaveLength(1);
    await notices[0].undo?.();
    expect(store.get("transaction", id)).toBeNull();
    store.put("account", {
      ...store.get("account", main),
      archivedAt: store.ctx.now,
    });
    await expect(
      saveSheet(writer, store.ctx.newId(), warning, "50", "submit"),
    ).rejects.toThrow("compte");
    expect(submitted).toHaveLength(2);
  });
  it.each(["done", "ignore"] as const)(
    "re-reads pending detail for %s and offers the matching undo",
    async (action) => {
      const { writer, submitted, notices } = environment();
      const html = render({ kind: "pending", id: pending });
      for (const label of [
        "De Voyage à Compte courant",
        "Billets de train",
        "le 1er décembre",
        "Payés avec la poche",
        "C’est fait",
        "Ignorer",
      ])
        expect(html).toContain(label);
      await savePending(writer, pending, action);
      expect(submitted[0].type).toBe(
        action === "done" ? "transfer.done" : "transfer.delete",
      );
      await expect(savePending(writer, pending, action)).rejects.toThrow();
      expect(submitted).toHaveLength(1);
      await notices[0].undo?.();
      expect(submitted[1].type).toBe(
        action === "done" ? "transaction.delete" : "transfer.restore",
      );
      expect(
        accountsBundle(store.state, { today }).pending.some(
          (t) => t.id === pending,
        ),
      ).toBe(true);
    },
  );
  it("never undoes another device's earlier confirmation", async () => {
    const { writer, notices } = environment();
    const sibling = store.ctx.newId();
    writer.run = (async () =>
      store.ok({
        type: "transfer.done",
        id: pending,
        body: { transactionId: sibling, date: today },
      })) as Run;
    await expect(savePending(writer, pending, "done")).rejects.toThrow();
    expect(notices).toHaveLength(0);
    expect(store.get("transaction", sibling)).not.toBeNull();
  });
});
it("does not confirm or ignore a transfer revised since the slip or sheet was read", async () => {
  const { writer, submitted } = environment();
  await expect(
    savePending(writer, pending, "done", {
      title: "Reprendre 1 €",
      detail: "de la poche Voyage",
    }),
  ).rejects.toThrow();
  await expect(
    savePending(writer, pending, "ignore", {
      title: "De Voyage à Compte courant",
      amount: "1 €",
    }),
  ).rejects.toThrow();
  expect(submitted).toHaveLength(0);
});
it("hands only a bank correction with a saved adjustment to the account amount", async () => {
  const { writer } = environment();
  const corrected = vi.fn();
  const sheet = { kind: "correct" as const, id: main };
  await saveSheet(
    { ...writer, corrected },
    store.ctx.newId(),
    sheet,
    "1482,35",
    "submit",
  );
  expect(corrected).not.toHaveBeenCalled();
  await saveSheet(
    { ...writer, corrected },
    store.ctx.newId(),
    sheet,
    "1481,35",
    "submit",
  );
  expect(corrected).toHaveBeenCalledExactlyOnceWith(main, 148135);
});
it("cannot undo a confirmation over a later edit to that transaction", async () => {
  const { writer, submitted, notices } = environment();
  await savePending(writer, pending, "done");
  const tx = store.get("pendingTransfer", pending)?.transferTransactionId;
  if (!tx) throw Error("missing transaction");
  store.put("transaction", {
    ...store.get("transaction", tx),
    description: "modifié",
  });
  await expect(notices[0].undo?.()).rejects.toThrow("Les données ont changé");
  expect(submitted).toHaveLength(1);
  expect(store.get("transaction", tx)?.description).toBe("modifié");
});
it("cannot undo an adjustment over a newer version of the same record", async () => {
  const { writer, submitted, notices } = environment();
  await saveSheet(
    writer,
    store.ctx.newId(),
    { kind: "correct", id: main },
    "1300",
    "submit",
  );
  const tx = store
    .all("transaction")
    .find((t) => t.amount === -18235 && t.type === "adjustment");
  if (!tx) throw Error("missing adjustment");
  store.put("transaction", { ...tx, amount: -18000 });
  await expect(notices[0].undo?.()).rejects.toThrow("Les données ont changé");
  expect(submitted).toHaveLength(1);
});

describe("a pot's monthly amount, typed (AC-57)", () => {
  const sheet = { kind: "monthly", id: pot } as const;
  const read = (raw?: string, on: AccountSheetRequest = sheet) =>
    readSheet(store.state, today, store.ctx.newId(), on, raw);
  it("starts on the line's amount, or on the one being tried", () => {
    expect(read()).toMatchObject({
      title: "Chaque mois",
      raw: "200",
      valid: false,
    });
    expect(read(undefined, { ...sheet, amount: 23000 })).toMatchObject({
      raw: "230",
      valid: true,
    });
    expect(read("")).toMatchObject({ raw: "", valid: false, error: null });
    expect(read("5")).toMatchObject({
      hint: expect.stringContaining("Indique au moins"),
      valid: false,
    });
    expect(render(sheet)).toContain("Chaque mois");
  });
  it("a sum still being typed is no error; one that can't be read is", () => {
    for (const raw of ["200+", "200+50+", "1.234"])
      expect(read(raw)).toMatchObject({ raw, valid: false, error: null });
    expect(read("200+50")).toMatchObject({ amount: 25000, valid: true });
    expect(read("-")).toMatchObject({ error: "Indique un montant" });
    expect(read("200x")).toMatchObject({ error: "Indique un montant" });
  });
  it("keeps it on the line, and takes it back", async () => {
    const { writer, submitted, notices } = environment();
    await expect(
      saveSheet(writer, store.ctx.newId(), sheet, "5", "submit"),
    ).rejects.toThrow("Indique au moins");
    await saveSheet(writer, store.ctx.newId(), sheet, "235,50", "submit");
    expect(submitted).toMatchObject([
      { type: "line.patch", body: { amount: 23550 } },
    ]);
    await notices[0].undo?.();
    expect(read()).toMatchObject({ raw: "200" });
  });
  it("closes once the line has gone", () => {
    for (const line of store.state.all("line"))
      if (line.potId === pot) store.ok({ type: "line.archive", id: line.id });
    expect(read()).toMatchObject({ kind: "gone" });
  });
});

it("lets a savings account at zero receive a transfer, not send one (AC-41)", () => {
  store.ok({ type: "account.correct", id: bank, body: { balance: 599668 } });
  const id = store.ctx.newId();
  const view = readSheet(store.state, today, id, {
    kind: "transfer",
    draft: draft(),
  });
  if (view.kind !== "transfer") throw Error("no transfer");
  const loose = (places: { accountId: string; potId: string | null }[]) =>
    places.some((p) => p.accountId === bank && p.potId === null);
  expect(loose(view.places)).toBe(true);
  expect(loose(view.sources)).toBe(false);
  // Turned round, it stays in sight on both sides.
  const turned = readSheet(store.state, today, id, {
    kind: "transfer",
    draft: {
      ...draft(),
      accountId: bank,
      potId: null,
      toAccountId: main,
      toPotId: null,
    },
  });
  if (turned.kind !== "transfer") throw Error("no transfer");
  expect(loose(turned.sources)).toBe(true);
});

it("opens the purchase behind a pending transfer (AC-04)", () => {
  const tx = store.get("pendingTransfer", pending)?.sourceTransactionId;
  expect(render({ kind: "pending", id: pending })).toMatch(
    new RegExp(`<a[^>]*href="/activity\\?period=all&amp;tx=${tx}"`),
  );
});

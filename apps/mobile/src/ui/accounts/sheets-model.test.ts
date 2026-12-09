import { ApiError, ERROR_MESSAGES, SCHEMA_MESSAGES } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { accountsFrom } from "@/data/accounts-data";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, ids } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import {
  correctSheet,
  correctWriteMessage,
  pendingAmountCheck,
} from "./sheets-model";

const plain = (s: string | null | undefined) =>
  s?.replace(/[  ]/g, " ") ?? null;

function seed() {
  const data = applyQueue(bootstrapFixture(), emptyQueue());
  return { data, acc: accountsFrom(data, true) };
}

describe("pendingAmountCheck (Phase 4 Decisions: a potRepay stays within 1 … min(expense, available + its own))", () => {
  const { data, acc } = seed();
  const billets = data.pendingTransfers.find(
    (p) => p.id === ids.pendingTransfers.voyageBilletsDeTrain,
  );
  if (!billets) throw new Error("seed");

  it("up to the expense's amount is fine (Billets de train, 180 €)", () => {
    expect(pendingAmountCheck(billets, 15000, data, acc)).toBeNull();
    expect(pendingAmountCheck(billets, 18000, data, acc)).toBeNull();
  });

  it("above the expense: the pot's sentence, with what it could give (1 800 €)", () => {
    expect(plain(pendingAmountCheck(billets, 18001, data, acc))).toBe(
      "La poche Voyage contient 1 800,00 €.",
    );
  });

  it("no amount: the amount's own message", () => {
    expect(pendingAmountCheck(billets, null, data, acc)).toBe(
      SCHEMA_MESSAGES.amountMissing,
    );
  });

  it("a leftover into a pot has no cap", () => {
    const leftover = {
      ...billets,
      kind: "leftoverToPot" as const,
      fromPotId: null,
      toPotId: ids.pots.voyage,
      sourceTransactionId: null,
    };
    expect(pendingAmountCheck(leftover, 999999, data, acc)).toBeNull();
  });
});

describe("correctSheet (accounts.md § Correct balance)", () => {
  it("a gap: _Ajustement de −12,40 €_ and _Corriger le solde_", () => {
    const s = correctSheet({
      current: 148235,
      typed: 146995,
      loan: false,
      online: true,
    });
    expect(plain(s.preview)).toBe("Ajustement de −12,40 €");
    expect(s.button).toBe("Corriger le solde");
    expect(s.canSave).toBe(true);
    expect(s.note).toBeNull();
  });

  it("the same balance: _C’est le même solde_, online only", () => {
    const online = correctSheet({
      current: 148235,
      typed: 148235,
      loan: false,
      online: true,
    });
    expect(online.button).toBe("C’est le même solde");
    expect(online.preview).toBeNull();
    expect(online.canSave).toBe(true);
    const offline = correctSheet({
      current: 148235,
      typed: 148235,
      loan: false,
      online: false,
    });
    expect(offline.canSave).toBe(false);
    expect(offline.note).toBe("Disponible en ligne");
  });

  it("a gap offline is queued like any operation", () => {
    const s = correctSheet({
      current: 148235,
      typed: 100000,
      loan: false,
      online: false,
    });
    expect(s.canSave).toBe(true);
    expect(s.note).toBeNull();
  });

  it("a loan: _Corriger le reste à payer_, _Reste à payer affiché par ta banque_", () => {
    const s = correctSheet({
      current: 324000,
      typed: 320000,
      loan: true,
      online: true,
    });
    expect(s.title).toBe("Corriger le reste à payer");
    expect(s.fieldLabel).toBe("Reste à payer affiché par ta banque");
    expect(s.pocketLabel).toBe("Solde dans Pocket");
  });

  it("nothing typed yet: no preview, the button can't save", () => {
    const s = correctSheet({
      current: 148235,
      typed: null,
      loan: false,
      online: true,
    });
    expect(s.preview).toBeNull();
    expect(s.canSave).toBe(false);
  });
});

describe("correctWriteMessage", () => {
  it("an op that may be on the server: _Le serveur ne répond pas…_, nothing written", () => {
    expect(
      correctWriteMessage(new ApiError(0, "server", ERROR_MESSAGES.server)),
    ).toBe(ERROR_MESSAGES.server);
  });
  it("the server's own words otherwise", () => {
    expect(correctWriteMessage(new ApiError(400, "invalid", "Non"))).toBe(
      "Non",
    );
    expect(correctWriteMessage(new Error("boom"))).toBe(ERROR_MESSAGES.network);
  });
});

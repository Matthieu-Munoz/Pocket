// _C’est fait_ on a pot's purchase (LG-67) writes a real transfer: what it
// writes, that nothing is left to do after, and that _Annuler_ takes back
// that transfer only as it was written.
import {
  CONFLICT_MESSAGES,
  type CommandInput,
  type LocalState,
  ledgerPendingTransfers,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { PendingTransferNote } from "./pending-transfer";
import type { ActivityWorld } from "./rows";

type Snack = [string, { label: string; onAction: () => void }?];
const ui = vi.hoisted(() => ({
  store: null as TestStore | null,
  /** The records this tab last drew, when the store has newer ones. */
  drawn: null as LocalState | null,
  buttons: [] as { children: unknown; href?: string; onClick?: () => void }[],
  snacks: [] as unknown[],
}));
vi.mock("@/ui/plan/local-data", async (real) => {
  const { commandResult } = await real<typeof import("@/ui/plan/local-data")>();
  return {
    useStoreWriter: () => ({
      run: async (command: CommandInput) => commandResult(store().run(command)),
      state: () => ui.drawn ?? store().state,
    }),
  };
});
vi.mock("@/ui/system/button", () => ({
  Button: (p: (typeof ui.buttons)[number]) => {
    ui.buttons.push(p);
    return null;
  },
}));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show: (...snack: Snack) => ui.snacks.push(snack) }),
}));

const pendingId = X.pendingTransfers.voyageBilletsDeTrain;
function store(): TestStore {
  if (!ui.store) throw new Error("Missing test store");
  return ui.store;
}
const waiting = () =>
  ledgerPendingTransfers(store().state).filter(
    (p) => p.id === pendingId && !p.doneAt && !p.deletedAt,
  );
const transferOf = () => {
  const { state } = store();
  const id = state.get("pendingTransfer", pendingId)?.transferTransactionId;
  return id ? state.get("transaction", id) : null;
};
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));
function open() {
  ui.buttons = [];
  const { state } = store();
  const tx = state.get("transaction", X.transactions.billetsDeTrain);
  const html = renderToStaticMarkup(
    <PendingTransferNote
      tx={tx as never}
      pending={ledgerPendingTransfers(state)}
      world={
        {
          pots: state.all("pot"),
          accounts: state.all("account"),
        } as unknown as ActivityWorld
      }
      today={W.today}
    />,
  );
  return { html, done: ui.buttons.find((b) => b.children === "C’est fait") };
}
const undo = async () => {
  const [, action] = ui.snacks.at(-1) as Snack;
  expect(action?.label).toBe("Annuler");
  action?.onAction();
  await settled();
};

beforeEach(() => {
  ui.store = new TestStore(W, W.today);
  ui.drawn = null;
  ui.snacks = [];
});

it("writes the pot's 180 € to the account, today, once, and leaves nothing to do", async () => {
  const { html, done } = open();
  expect(html).toMatch(/180\s€ à reprendre de la poche Voyage/);
  expect(ui.buttons.map((b) => b.href)).toContainEqual(
    expect.stringContaining(pendingId),
  );
  const before = store().state.all("transaction").length;
  done?.onClick?.();
  done?.onClick?.();
  await settled();
  expect(store().state.all("transaction")).toHaveLength(before + 1);
  expect(transferOf()).toMatchObject({
    type: "transfer",
    amount: 18000,
    date: "2026-12-10",
    potId: X.pots.voyage,
    toAccountId: X.accounts.compteCourant,
  });
  expect(waiting()).toHaveLength(0);
  expect(ui.snacks).toHaveLength(1);
  expect((ui.snacks[0] as Snack)[0]).toMatch(/^180\s€ sur ton compte courant/);
  // Drawn again, nothing is left.
  expect(open().html).toBe("");
});

it("Annuler takes the transfer back and the repayment waits again", async () => {
  open().done?.onClick?.();
  await settled();
  const made = transferOf();
  await undo();
  expect(
    store().state.record("transaction", made?.id as never)?.deletedAt,
  ).not.toBeNull();
  expect(waiting()).toMatchObject([{ id: pendingId, amount: 18000 }]);
  expect(ui.snacks).toHaveLength(1);
});

it("Annuler leaves a transfer changed since, and says so", async () => {
  open().done?.onClick?.();
  await settled();
  const made = transferOf();
  if (!made) throw new Error("no transfer");
  store().put("transaction", { ...made, description: "Changé ailleurs" });
  await undo();
  expect(waiting()).toHaveLength(0);
  expect(transferOf()?.description).toBe("Changé ailleurs");
  expect(ui.snacks.at(-1)).toEqual([CONFLICT_MESSAGES.changedRecord]);
});

it("refuses a repayment settled elsewhere since it was drawn, with no Annuler of that one", async () => {
  const { done } = open();
  ui.drawn = store().state;
  store().ok({
    type: "transfer.done",
    id: pendingId,
    body: { date: W.today },
  });
  const before = store().state.all("transaction").length;
  done?.onClick?.();
  await settled();
  expect(store().state.all("transaction")).toHaveLength(before);
  expect(ui.snacks).toEqual([[CONFLICT_MESSAGES.changedTransfer]]);
});

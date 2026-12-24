import {
  type CommandInput,
  COMPTES_COPY as copy,
  type LocalState,
  NBSP,
  newId,
  runCommand,
  type TransferDraft,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import {
  FIXTURE_DEVICE_ID,
  stateFromWorld,
} from "@pocket/shared/fixtures/state-from-world";
import { TestStore } from "@pocket/shared/views/testing";
import { motion } from "@pocket/tokens";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, render } from "@/test/native-host";
import { usePendingTransfer } from "./account-sheet-save";
import { type AccountSheetRequest, BalanceSheet } from "./BalanceSheet";

// The native shell and Pocket controls forward presses. Reads and the command
// under the local store use the same example ledger as the app, offline.
type Props = {
  onPress: () => void;
  disabled?: boolean;
  onDismissRequest: () => void;
  properties: { shouldDismissOnBackPress: boolean };
  onRetry: () => void;
  onDiscard: () => void;
  onKeep: () => void;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  value: string;
  children?: ReactNode;
  label?: string;
  fullWidth?: boolean;
  style?: { minHeight?: number; alignSelf?: string; maxWidth?: string };
  message?: string;
  accessibilityLabel?: string;
  sentence?: string;
};
const ui = vi.hoisted(() => {
  const controls = new Map<string, Props>();
  const record = (key?: string) => (props: Props) => {
    controls.set(key ?? props.label ?? props.accessibilityLabel ?? "", props);
    return props.children;
  };
  return {
    controls,
    paste: (_: string) => {},
    reservation: vi.fn(),
    words: new Set<string>(),
    spoken: new Set<string>(),
    record,
    run: vi.fn(),
    show: vi.fn(),
    cue: vi.fn(),
    own: vi.fn(),
    close: vi.fn(),
    saved: vi.fn(),
    corrected: vi.fn(),
    open: vi.fn(),
    kept: vi.fn(),
    state: null as LocalState | null,
    meta: { lastHlc: "" },
    get current() {
      if (!this.state) throw Error("missing fixture");
      return this.state;
    },
  };
});
vi.mock("../add/AmountCatcher", () => ({
  AmountCatcher: (p: { onPaste: (copied: string) => void }) => {
    ui.paste = p.onPaste;
    return null;
  },
}));
vi.mock("expo-clipboard", () => ({}));
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return {
    ...reactNative,
    View: ({ children, accessibilityLabel, style }: Props) => {
      if (style?.minHeight) ui.reservation(style, children == null);
      if (accessibilityLabel) ui.spoken.add(accessibilityLabel);
      return children;
    },
    Text: ({ children, ...props }: Props) => {
      if (typeof children === "string") ui.words.add(children);
      return <reactNative.Text {...props}>{children}</reactNative.Text>;
    },
  };
});
vi.mock("@expo/ui/jetpack-compose", () => ({
  ModalBottomSheet: ui.record("sheet"),
  RNHostView: ui.record("host"),
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
vi.mock("@/data/local-store", () => ({
  useLocalStore: () => ({
    get state() {
      return ui.state;
    },
    run: ui.run,
    meta: ui.meta,
  }),
  useBundle: (read: (state: LocalState) => unknown) => read(ui.current),
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/PocketHost", () => ({ PocketHost: ui.record("pocket") }));
vi.mock("../system/Pressable", () => ({ ScrollPress: ui.record("scroll") }));
vi.mock("../system/PressBase", () => ({ PressBase: ui.record() }));
vi.mock("../system/Button", async () => {
  const { Text } = await import("@/test/native-host");
  const record = ui.record();
  return {
    Button: (props: Props) => {
      record(props);
      return <Text>{props.label}</Text>;
    },
  };
});
vi.mock("../system/RingPressable", () => ({ RingPressable: ui.record() }));
vi.mock("../system/SelectField", () => ({ SelectField: ui.record() }));
vi.mock("../system/IconButton", () => ({ IconButton: ui.record() }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/haptics", () => ({ haptic: ui.cue }));
vi.mock("../own-change", () => ({
  noteOwnChange: ui.own,
  ownChangeNow: () => false,
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: ui.show }),
}));
vi.mock("../pocket/ResultStrip", () => ({ ResultStrip: ui.record("result") }));
// Mounted all along, it draws only its message.
vi.mock("../system/FormError", () => {
  const shown = ui.record("error");
  return {
    FormError: (p: Parameters<typeof shown>[0] & { message: string | null }) =>
      p.message ? shown(p) : null,
  };
});
vi.mock("../system/ConfirmDialog", () => ({
  DiscardDialog: ui.record("discard"),
}));
vi.mock("../plan/useOnline", async () => ({
  writeErrorMessage: (e: Error) => e.message,
}));
vi.mock("../close/AmountSheet", () => ({
  AmountSheet: ui.record("amount-sheet"),
}));
vi.mock("./routes", () => ({ openTransaction: ui.open }));
vi.mock("@/data/close", () => ({ QUEUED_AT_CLOSE: "queued" }));

const { compteCourant: main, livretA: bank, pretAuto: loan } = X.accounts;
const id = X.pendingTransfers.voyageBilletsDeTrain;
const draft: TransferDraft = {
  accountId: bank,
  potId: X.pots.voyage,
  toAccountId: main,
  toPotId: null,
  origin: "ordinary",
  amount: 0,
};
const ctx = {
  today: W.today,
  now: "2026-12-10T12:00:00.000Z",
  deviceId: FIXTURE_DEVICE_ID,
  newId,
};
let ledger: TestStore;
function write(cmd: CommandInput, options?: { beforeEmit?: () => void }) {
  const result = runCommand(ui.current, cmd, ctx);
  if ("writes" in result && result.writes.length) {
    ledger.apply(result.writes);
    ui.state = ledger.state;
    const tx = result.writes.find((w) => w.kind === "transaction");
    if (tx)
      ui.meta.lastHlc = ui.current.record("transaction", tx.id)?.hlc ?? "";
    options?.beforeEmit?.();
  }
  return result;
}
beforeEach(() => {
  vi.clearAllMocks();
  ui.controls.clear();
  ui.words.clear();
  ui.spoken.clear();
  ledger = new TestStore(W);
  ui.state = ledger.state;
  ui.meta.lastHlc = "";
  ui.run.mockImplementation(write);
});
function control(name: string) {
  const value = ui.controls.get(name);
  if (!value) throw Error(`Missing ${name} in ${[...ui.controls.keys()]}`);
  return value;
}
function press(name: string) {
  control(name).onPress();
}
function sheet(request: AccountSheetRequest) {
  return (
    <BalanceSheet
      request={request}
      onClose={ui.close}
      onPendingSaved={ui.saved}
      onCorrected={ui.corrected}
      onKept={ui.kept}
    />
  );
}

it.each<[AccountSheetRequest, string, string, string]>([
  [
    { kind: "correct", id: main },
    "Corriger le solde",
    "account.correct",
    "transaction.delete",
  ],
  [
    { kind: "allocate", id: bank },
    "Voyage",
    "transaction.upsert",
    "transaction.delete",
  ],
  [
    { kind: "transfer", draft },
    "Noter le virement",
    "transaction.upsert",
    "transaction.delete",
  ],
  [
    { kind: "pending", id },
    "C’est fait",
    "transfer.done",
    "transaction.delete",
  ],
  [{ kind: "pending", id }, "Ignorer", "transfer.delete", "transfer.restore"],
])(
  "guards %j through a refusal, retry, success and undo",
  async (request, action, command, undo) => {
    const wait = Promise.withResolvers<unknown>();
    ui.run.mockReturnValueOnce(wait.promise);
    const view = await mount(sheet(request));
    try {
      if (request.kind !== "pending") await live(() => press("2"));
      await live(() => {
        press(action);
        press(request.kind === "pending" ? "Ignorer" : action);
      });
      expect(ui.run).toHaveBeenCalledTimes(1);
      const first = ui.run.mock.calls[0]?.[0];
      expect(first.type).toBe(command);
      if (command === "transaction.upsert")
        expect(first.body).toMatchObject({ amount: 200, date: W.today });
      expect(control("sheet").properties.shouldDismissOnBackPress).toBe(false);
      await live(() => control("sheet").onDismissRequest());
      expect(ui.close).not.toHaveBeenCalled();
      await live(() => wait.resolve({ error: "invalid", message: "Refus" }));
      expect(control("error").message).toBe("Refus");
      expect(ui.close).not.toHaveBeenCalled();
      expect(ui.saved).not.toHaveBeenCalled();
      expect(ui.corrected).not.toHaveBeenCalled();
      expect(ui.cue.mock.calls).toEqual([["reject"]]);
      expect(ui.own).not.toHaveBeenCalled();
      await live(() => control("error").onRetry());
      expect(ui.own).toHaveBeenCalledOnce();
      if (first.body && command !== "transfer.done")
        expect(ui.run.mock.calls[1]?.[0].body).toMatchObject(first.body);
      expect(ui.close).toHaveBeenCalledOnce();
      expect(ui.show).toHaveBeenCalledOnce();
      if (action !== "Ignorer") expect(ui.cue).toHaveBeenCalledWith("confirm");
      if (request.kind === "pending")
        expect(ui.saved).toHaveBeenCalledWith(
          id,
          action === "Ignorer" ? "ignore" : "done",
        );
      const snackbar = ui.show.mock.calls[0]?.[0];
      if (request.kind === "correct") {
        expect(ui.corrected).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            account: expect.objectContaining({ id: main, balance: 200 }),
            transaction: expect.objectContaining({
              accountId: main,
              type: "adjustment",
              amount: 200 - 148235,
            }),
          }),
        );
      } else expect(ui.corrected).not.toHaveBeenCalled();
      ui.run.mockResolvedValueOnce({ result: {} });
      await live(() => snackbar.action.onPress());
      expect(ui.run.mock.calls[2]?.[0]).toMatchObject({ type: undo });
      expect(ui.run.mock.calls[2]?.[1]).toEqual({ beforeEmit: ui.own });
    } finally {
      await view.unmount();
    }
  },
);

it.each(["C’est fait", "Ignorer"])(
  "keeps the slip if an earlier queued edit changes it after the %s tap",
  async (action) => {
    const screen = await mount(sheet({ kind: "pending", id }));
    try {
      ui.run.mockImplementationOnce((cmd: CommandInput, options) => {
        ledger.put("pendingTransfer", {
          ...ledger.get("pendingTransfer", id),
          amount: 9000,
        });
        ui.state = ledger.state;
        return write(cmd, options);
      });
      await live(() => press(action));
      expect(ledger.get("pendingTransfer", id)).toMatchObject({
        amount: 9000,
        doneAt: null,
      });
      expect(ui.saved).not.toHaveBeenCalled();
      expect(ui.close).not.toHaveBeenCalled();
      expect(ui.cue.mock.calls).toEqual([["reject"]]);
      expect(ui.words.has("90 €")).toBe(true);
      expect(control("error").message).toBe(copy.changedTransfer);
      expect(control("error").onRetry).toBeUndefined();
      await live(() => press(action));
      expect(ui.saved).toHaveBeenCalledOnce();
    } finally {
      await screen.unmount();
    }
  },
);

it.each(["C’est fait", "Ignorer"])(
  "retires a failed %s retry when sync changes the displayed amount",
  async (action) => {
    const request = { kind: "pending" as const, id };
    const screen = await mount(sheet(request));
    try {
      ui.run.mockResolvedValueOnce({ error: "invalid", message: "Refus" });
      await live(() => press(action));
      const retry = control("error").onRetry;
      expect(control("error").message).toBe("Refus");
      ledger.put("pendingTransfer", {
        ...ledger.get("pendingTransfer", id),
        amount: 9000,
      });
      ui.state = ledger.state;
      await screen.rerender(sheet(request));
      expect(ui.words.has("90 €")).toBe(true);
      // The line leaves, out of reach, then is gone.
      await live(
        () =>
          new Promise((gone) =>
            setTimeout(gone, motion.web.exit.duration + 20),
          ),
      );
      ui.controls.delete("error");
      await screen.rerender(sheet(request));
      expect(ui.controls.has("error")).toBe(false);
      await live(() => retry());
      expect(ui.run).toHaveBeenCalledOnce();
      expect(ui.saved).not.toHaveBeenCalled();
      expect(ui.close).not.toHaveBeenCalled();
      await live(() => press(action));
      expect(ui.run).toHaveBeenCalledTimes(2);
      expect(ui.close).toHaveBeenCalledOnce();
    } finally {
      await screen.unmount();
    }
  },
);

it.each<
  [AccountSheetRequest, string, "transaction" | "pendingTransfer" | "source"]
>([
  [{ kind: "correct", id: main }, "Corriger le solde", "transaction"],
  [{ kind: "allocate", id: bank }, "Voyage", "transaction"],
  [{ kind: "transfer", draft }, "Noter le virement", "transaction"],
  [{ kind: "pending", id }, "C’est fait", "transaction"],
  [{ kind: "pending", id }, "C’est fait", "pendingTransfer"],
  [{ kind: "pending", id }, "Ignorer", "source"],
])(
  "keeps a newer revision after %j (%s) if sync runs before the save promise resolves",
  async (request, action, changed) => {
    const source = ledger.get("pendingTransfer", id)?.sourceTransactionId;
    if (!source) throw Error("missing expense");
    const screen = await mount(sheet(request));
    try {
      ui.run.mockImplementationOnce((cmd: CommandInput, options) => {
        const outcome = write(cmd, options);
        if ("error" in outcome) throw Error(outcome.message);
        const tx = outcome.writes.find((w) => w.kind === "transaction");
        if (changed === "pendingTransfer")
          ledger.put("pendingTransfer", ledger.get("pendingTransfer", id));
        else {
          const key = changed === "source" ? source : tx?.id;
          if (!key) throw Error("missing transaction");
          ledger.put("transaction", ledger.get("transaction", key));
        }
        ui.state = ledger.state;
        return outcome;
      });
      if (request.kind !== "pending") await live(() => press("2"));
      await live(() => press(action));
      await live(() => ui.show.mock.calls[0]?.[0].action.onPress());
      expect(ui.run).toHaveBeenCalledOnce();
      expect(ui.show).toHaveBeenLastCalledWith({ message: copy.changedRecord });
    } finally {
      await screen.unmount();
    }
  },
);

it("protects the confirmed transaction if a pending edit is ahead of Undo in the queue", async () => {
  const screen = await mount(sheet({ kind: "pending", id }));
  try {
    await live(() => press("C’est fait"));
    const transactionId = ui.run.mock.calls[0]?.[0].body.transactionId;
    ui.run.mockImplementationOnce((cmd: CommandInput, options) => {
      ledger.put("pendingTransfer", ledger.get("pendingTransfer", id));
      ui.state = ledger.state;
      return write(cmd, options);
    });
    await live(() => ui.show.mock.calls[0]?.[0].action.onPress());
    expect(ui.run).toHaveBeenCalledTimes(2);
    expect(ledger.get("transaction", transactionId)).not.toBeNull();
    expect(ui.show).toHaveBeenLastCalledWith({ message: copy.changedRecord });
  } finally {
    await screen.unmount();
  }
});

it("checks an unchanged loan and never offers undo for a verification", async () => {
  const view = await mount(sheet({ kind: "correct", id: loan }));
  await live(() => press("C’est le bon"));
  expect(ui.run.mock.calls[0]?.[0]).toMatchObject({
    type: "account.correct",
    id: loan,
    body: { balance: 324000 },
  });
  expect(ui.show.mock.calls[0]?.[0].action).toBeUndefined();
  expect(ui.corrected).not.toHaveBeenCalled();
  await view.unmount();
});

it("clears a prefilled balance without making it zero, and reads all rapid keys before saving", async () => {
  const view = await mount(sheet({ kind: "correct", id: main }));
  await live(() => press("Effacer"));
  expect(control("Corriger le solde").disabled).toBe(true);
  await live(() => {
    for (const key of ["1", "2", "Virgule", "0", "3", "Changer de signe"])
      press(key);
    press("Corriger le solde");
  });
  expect(ui.run.mock.calls[0]?.[0].body.balance).toBe(-1203);
  await view.unmount();
});

it("a refused paste saves nothing, on every sheet, until the amount is edited (KD3)", async () => {
  let view = await mount(sheet({ kind: "correct", id: main }));
  const words = (text: string) =>
    [...ui.words].filter((word) => word === text).length;
  await live(() => {
    for (const key of ["Effacer", "1", "2"]) press(key);
  });
  await live(() => ui.paste("bonjour"));
  expect(words("Indique un montant")).toBe(1);
  expect(control("Corriger le solde").disabled).toBe(true);
  await live(() => press("Corriger le solde"));
  expect(ui.run).not.toHaveBeenCalled();
  expect(ui.close).not.toHaveBeenCalled();
  // The next key goes on with the 12 that stayed.
  await live(() => press("3"));
  expect(control("Corriger le solde").disabled).toBe(false);
  await live(() => press("Corriger le solde"));
  expect(ui.run.mock.calls[0]?.[0].body.balance).toBe(12300);
  await view.unmount();

  vi.clearAllMocks();
  view = await mount(sheet({ kind: "allocate", id: bank }));
  const pot = () => control("Voyage");
  expect(pot().disabled).toBe(false);
  await live(() => ui.paste("bonjour"));
  expect(pot().disabled).toBe(true);
  await live(() => pot().onPress());
  expect(ui.run).not.toHaveBeenCalled();
  // Its own amount pasted over itself is an edit.
  await live(() => ui.paste("5"));
  expect(pot().disabled).toBe(false);
  await view.unmount();
});

it("doesn't replace a typed allocation when the available amount changes", async () => {
  const request = { kind: "allocate" as const, id: bank };
  const view = await mount(sheet(request));
  await live(() => {
    for (const key of ["2", "0", "3"]) press(key);
  });
  expect(control("Voyage").disabled).toBeFalsy();
  ui.state = stateFromWorld({
    ...W,
    accounts: W.accounts.map((a) =>
      a.id === bank ? { ...a, startingBalance: a.startingBalance - 100 } : a,
    ),
  });
  await view.rerender(sheet(request));
  expect(control("Voyage").disabled).toBe(true);
  await live(() => press("Voyage"));
  expect(ui.run).not.toHaveBeenCalled();
  await view.unmount();
});

it("keeps the warning reminder across endpoint changes and clears it on a fresh transfer", async () => {
  const view = await mount(
    sheet({
      kind: "transfer",
      draft: { ...draft, origin: "warning", amount: 100 },
    }),
  );
  expect(ui.words.has("Fais-le à ta banque, puis note-le ici.")).toBe(true);
  ui.words.clear();
  const from = control("De");
  expect(control("Vers").options).toEqual(from.options);
  await live(() => control("Vers").onChange(from.value));
  // Turned round, not two of the same place (AN-47); still the bank's to do.
  expect(control("Vers").value).toBe(from.value);
  expect(control("De").value).not.toBe(from.value);
  expect(ui.words.has("Fais-le à ta banque, puis note-le ici.")).toBe(true);
  await view.unmount();
  ui.words.clear();
  const ordinary = await mount(sheet({ kind: "transfer", draft }));
  expect(ui.words.has("Fais-le à ta banque, puis note-le ici.")).toBe(false);
  await ordinary.unmount();
});

it.each<[AccountSheetRequest, string]>([
  [{ kind: "correct", id: main }, "C’est le bon"],
  [{ kind: "allocate", id: bank }, "Voyage"],
  [{ kind: "transfer", draft: { ...draft, amount: 200 } }, "Noter le virement"],
  [{ kind: "pending", id }, "C’est fait"],
])(
  "rechecks an obsolete %j against the store before committing",
  async (request, action) => {
    const view = await mount(sheet(request));
    const handler = control(action).onPress;
    ui.state = stateFromWorld({
      ...W,
      accounts: [],
      pots: [],
      pendingTransfers: [],
    });
    await live(() => handler());
    expect(ui.run).not.toHaveBeenCalled();
    expect(ui.cue).not.toHaveBeenCalledWith("confirm");
    await view.unmount();
  },
);

let pending!: ReturnType<typeof usePendingTransfer>;
function Stack() {
  pending = usePendingTransfer(ui.saved);
  return null;
}
it("does not undo a concurrent confirmation from another device", async () => {
  const view = await mount(<Stack />);
  ui.run.mockResolvedValueOnce({
    writes: [],
    result: { transaction: { id: newId() } },
  });
  await live(async () => {
    expect(await pending.submit(id, "done")).toBe(false);
  });
  expect(ui.show).not.toHaveBeenCalled();
  expect(ui.saved).not.toHaveBeenCalled();
  expect(ui.cue).not.toHaveBeenCalled();
  await view.unmount();
});

it("keeps a changed amount after native Back and dismisses only on discard", async () => {
  const view = await mount(sheet({ kind: "correct", id: main }));
  await live(() => press("0"));
  expect(control("Corriger le solde").disabled).toBe(false);
  await live(() => control("sheet").onDismissRequest());
  expect(ui.close).not.toHaveBeenCalled();
  await live(() => control("discard").onKeep());
  expect(control("result").sentence).toContain("hors budget");
  await live(() => control("sheet").onDismissRequest());
  await live(() => control("discard").onDiscard());
  expect(ui.close).toHaveBeenCalledOnce();
  expect(ui.run).not.toHaveBeenCalled();
  await view.unmount();
});

it("never allocates an unseen increase in loose money arriving before the tap", async () => {
  const request = { kind: "allocate" as const, id: bank };
  const view = await mount(sheet(request));
  ui.state = stateFromWorld({
    ...W,
    accounts: W.accounts.map((a) =>
      a.id === bank ? { ...a, startingBalance: a.startingBalance + 10000 } : a,
    ),
  });
  await live(() => press("Voyage"));
  expect(ui.run).not.toHaveBeenCalled();
  await view.rerender(sheet(request));
  await live(() => press("Voyage"));
  expect(ui.run.mock.calls[0]?.[0].body.amount).toBe(30332);
  await view.unmount();
});

it("doesn't lose the entered transfer when the original recommendation changes", async () => {
  const view = await mount(
    sheet({
      kind: "transfer",
      draft: { ...draft, origin: "warning", amount: 100 },
    }),
  );
  await live(() => press("5"));
  await view.rerender(
    sheet({
      kind: "transfer",
      draft: { ...draft, origin: "warning", amount: 200 },
    }),
  );
  await live(() => press("Noter le virement"));
  expect(ui.run.mock.calls[0]?.[0]?.body.amount).toBe(500);
  await view.unmount();
});

it("recovers a transfer from a deleted pot using a newly chosen source", async () => {
  const request = {
    kind: "transfer" as const,
    draft: { ...draft, amount: 300 },
  };
  const view = await mount(sheet(request));
  ui.state = stateFromWorld({
    ...W,
    pots: W.pots.filter((p) => p.id !== X.pots.voyage),
  });
  await view.rerender(sheet(request));
  expect(control("Noter le virement").disabled).toBe(true);
  expect(control("result").sentence).toContain("poche");
  const cash = control("De").options.find((p) => p.label === "Espèces");
  if (!cash) throw Error("missing cash account");
  await live(() => control("De").onChange(cash.value));
  await live(() => press("Noter le virement"));
  expect(ui.run.mock.calls[0]?.[0].body).toMatchObject({
    amount: 300,
    accountId: X.accounts.especes,
    potId: null,
    toAccountId: main,
  });
  await view.unmount();
});

it("never marks a revised pending amount done before the sheet has shown it", async () => {
  const request = { kind: "pending" as const, id };
  const view = await mount(sheet(request));
  ui.state = stateFromWorld({
    ...W,
    pendingTransfers: W.pendingTransfers.map((p) =>
      p.id === id ? { ...p, amount: 9000 } : p,
    ),
  });
  await live(() => press("C’est fait"));
  expect(ui.run).not.toHaveBeenCalled();
  await view.rerender(sheet(request));
  expect(ui.words.has("90 €")).toBe(true);
  await live(() => press("C’est fait"));
  expect(ui.run.mock.calls[0]?.[0].type).toBe("transfer.done");
  await view.unmount();
});

it("shows a committed write once and keeps its undo on the exact accepted id", async () => {
  const wait = Promise.withResolvers<unknown>();
  ui.run.mockReturnValueOnce(wait.promise);
  const view = await mount(<Stack />);
  let result!: Promise<boolean>;
  await live(async () => {
    result = pending.submit(id, "done");
    expect(await pending.submit(id, "ignore")).toBe(false);
  });
  expect(pending.busy).toBe(id);
  const command = ui.run.mock.calls[0]?.[0];
  expect(command.type).toBe("transfer.done");
  expect(ui.run).toHaveBeenCalledOnce();
  await live(() => wait.resolve(write(command, ui.run.mock.calls[0]?.[1])));
  expect(await result).toBe(true);
  expect(ui.cue).toHaveBeenCalledOnce();
  expect(ui.saved).toHaveBeenCalledWith(id, "done");
  const undo = ui.show.mock.calls[0]?.[0].action;
  ui.run.mockResolvedValueOnce({ result: {} });
  await live(() => Promise.all([undo.onPress(), undo.onPress()]));
  expect(ui.run).toHaveBeenCalledTimes(2);
  expect(ui.run.mock.calls[1]?.[0]).toEqual({
    type: "transaction.delete",
    id: command.body.transactionId,
    ifUnchanged: [
      {
        kind: "transaction",
        id: command.body.transactionId,
        revision: expect.any(String),
      },
      { kind: "pendingTransfer", id, revision: expect.any(String) },
    ],
  });
  await view.unmount();
});

it("waits for the last key before offering one signed amount to TalkBack", async () => {
  vi.useFakeTimers();
  const view = await mount(sheet({ kind: "correct", id: main }));
  try {
    ui.spoken.clear();
    await live(() => {
      for (const key of ["2", "1", "Virgule", "0", "2", "Changer de signe"])
        press(key);
    });
    expect([...ui.spoken].some((label) => label.includes("21 euros"))).toBe(
      false,
    );
    await live(() => vi.advanceTimersByTime(600));
    expect(
      [...ui.spoken].some((label) => label.includes("moins 21 euros")),
    ).toBe(true);
  } finally {
    await view.unmount();
    vi.useRealTimers();
  }
});

it("reports exhausted loose savings as unavailable funds without saying the account disappeared", async () => {
  const request = {
    kind: "transfer" as const,
    draft: { ...draft, potId: null, amount: 200 },
  };
  const view = await mount(sheet(request));
  ui.state = stateFromWorld({
    ...W,
    accounts: W.accounts.map((a) =>
      a.id === bank ? { ...a, startingBalance: a.startingBalance - 20332 } : a,
    ),
  });
  await view.rerender(sheet(request));
  expect(control("Noter le virement").disabled).toBe(true);
  expect(control("result").sentence).toBe("Il n’y a que 0 €");
  await view.unmount();
});

it.each([
  {
    kind: "allocate" as const,
    id: bank,
    label: "Voyage",
    field: "amount",
    expected: 20332,
  },
  {
    kind: "correct" as const,
    id: main,
    label: "C’est le bon",
    field: "balance",
    expected: 148235,
  },
])(
  "keeps the accepted $kind prefill when sync raises the balance before retry",
  async ({ kind, id, label, field, expected }) => {
    const request = { kind, id };
    ui.run.mockResolvedValueOnce({ error: "invalid", message: "Refus" });
    const app = await mount(sheet(request));
    try {
      await live(() => press(label));
      expect(ui.run.mock.calls[0]?.[0].body[field]).toBe(expected);
      ui.state = stateFromWorld({
        ...W,
        accounts: W.accounts.map((a) =>
          a.id === id
            ? { ...a, startingBalance: a.startingBalance + 10000 }
            : a,
        ),
      });
      await app.rerender(sheet(request));
      expect(control("error").message).toBe("Refus");
      await live(() => control("error").onRetry());
      expect(ui.run.mock.calls[1]?.[0].body[field]).toBe(expected);
      expect(ui.close).toHaveBeenCalledOnce();
    } finally {
      await app.unmount();
    }
  },
);

it("revalidates the refused allocation against lower loose funds without silently reducing the retry", async () => {
  const request = { kind: "allocate" as const, id: bank };
  ui.run.mockResolvedValueOnce({ error: "invalid", message: "Refus" });
  const app = await mount(sheet(request));
  try {
    await live(() => press("Voyage"));
    ui.state = stateFromWorld({
      ...W,
      accounts: W.accounts.map((a) =>
        a.id === bank ? { ...a, startingBalance: a.startingBalance - 1 } : a,
      ),
    });
    await app.rerender(sheet(request));
    expect(control("Voyage").disabled).toBe(true);
    await live(() => control("error").onRetry());
    expect(ui.run).toHaveBeenCalledOnce();
    expect(ui.close).not.toHaveBeenCalled();
    expect(control("result").sentence).toBe("Il n’y a que 203,31 € à ranger");
  } finally {
    await app.unmount();
  }
});

it("still lets the first digit replace an untouched amount after a refusal", async () => {
  ui.run.mockResolvedValueOnce({ error: "invalid", message: "Refus" });
  const app = await mount(sheet({ kind: "allocate", id: bank }));
  try {
    await live(() => press("Voyage"));
    await live(() => press("1"));
    await live(() => press("Voyage"));
    expect(ui.run.mock.calls[1]?.[0].body.amount).toBe(100);
  } finally {
    await app.unmount();
  }
});

it.each([
  { height: 780, fontScale: 1, scrollKeys: false },
  { height: 510, fontScale: 1, scrollKeys: true },
  { height: 780, fontScale: 2, scrollKeys: true },
])(
  "keeps the save button reachable at height $height and font scale $fontScale",
  ({ height, fontScale, scrollKeys }) => {
    const before = { ...device };
    try {
      Object.assign(device, { height, fontScale });
      const tree = render(sheet({ kind: "correct", id: main }));
      function scrolls(text: string) {
        let node = tree.text(text);
        while (node.parent !== null) {
          node = tree.parentOf(node);
          if (node.props.nestedScrollEnabled) return true;
        }
        return false;
      }
      expect(scrolls("1")).toBe(scrollKeys);
      expect(scrolls("C’est le bon")).toBe(false);
    } finally {
      Object.assign(device, before);
    }
  },
);
it("keeps a transfer slip if its visible amount was superseded", async () => {
  const screen = await mount(<Stack />);
  await live(async () => {
    expect(
      await pending.submit(id, "done", {
        title: "Reprendre 1 €",
        detail: "de la poche Voyage",
      }),
    ).toBe(false);
  });
  expect(ui.run).not.toHaveBeenCalled();
  expect(ui.cue).not.toHaveBeenCalled();
  await screen.unmount();
});

it.each([1, 2])(
  "keeps space for a correction result when the field is cleared at %i×",
  async (fontScale) => {
    const scale = device.fontScale;
    device.fontScale = fontScale;
    const app = await mount(sheet({ kind: "correct", id: main }));
    try {
      const room = ui.reservation.mock.calls.at(-1)?.[0];
      expect(room.minHeight).toBeGreaterThanOrEqual(2 * 20 * fontScale);
      ui.reservation.mockClear();
      ui.controls.delete("result");
      await live(() => press("Effacer"));
      expect(ui.reservation).toHaveBeenCalledWith(room, true);
      expect(ui.controls.has("result")).toBe(false);
      ui.reservation.mockClear();
      await live(() => press("9"));
      expect(ui.reservation).toHaveBeenCalledWith(room, false);
      expect(control("result").sentence).toContain("Ajustement");
    } finally {
      device.fontScale = scale;
      await app.unmount();
    }
  },
);

it.each([1, 2])(
  "centres the correction result and a compact action at %i×",
  async (fontScale) => {
    const before = { ...device };
    Object.assign(device, { width: 320, fontScale });
    const app = await mount(sheet({ kind: "correct", id: main }));
    try {
      for (const label of ["C’est le bon", "Corriger le solde"]) {
        if (label === "Corriger le solde") await live(() => press("9"));
        expect(control(label).fullWidth).toBeFalsy();
        expect(control(label).style).toMatchObject({
          alignSelf: "center",
          maxWidth: "100%",
        });
        expect(ui.reservation.mock.calls.at(-1)?.[0]).toMatchObject({
          alignItems: "center",
          justifyContent: "center",
        });
      }
      await app.rerender(sheet({ kind: "transfer", draft }));
      expect(control("Noter le virement").fullWidth).toBe(true);
    } finally {
      Object.assign(device, before);
      await app.unmount();
    }
  },
);

it("turns the transfer round when Vers takes the pot it leaves from (AN-47)", async () => {
  const view = await mount(sheet({ kind: "transfer", draft }));
  const [pot, account] = [control("De").value, control("Vers").value];
  await live(() => press("5"));
  await live(() => control("Vers").onChange(pot));
  expect(control("De").value).toBe(account);
  expect(control("Vers").value).toBe(pot);
  expect(ui.words.has(copy.samePlace)).toBe(false);
  await live(() => press("Noter le virement"));
  expect(ui.run.mock.calls[0]?.[0].body).toMatchObject({
    amount: 500,
    accountId: main,
    potId: null,
    toAccountId: bank,
    toPotId: X.pots.voyage,
  });
  await view.unmount();
});

it("turns the two ends round with one press, the typed amount kept (AC-71)", async () => {
  const view = await mount(sheet({ kind: "transfer", draft }));
  const [from, to] = [control("De").value, control("Vers").value];
  await live(() => press("5"));
  await live(() => press(copy.turn));
  expect([control("De").value, control("Vers").value]).toEqual([to, from]);
  await live(() => press("Noter le virement"));
  expect(ui.run.mock.calls[0]?.[0].body).toMatchObject({
    amount: 500,
    accountId: main,
    toPotId: X.pots.voyage,
  });
  await view.unmount();
});

it("opens the purchase a transfer repays, once the sheet has left (AC-04)", async () => {
  const view = await mount(sheet({ kind: "pending", id }));
  const source = ledger.get("pendingTransfer", id)?.sourceTransactionId;
  await live(() => {
    press("Billets de train");
    press("Billets de train");
  });
  expect(ui.close).toHaveBeenCalledOnce();
  expect(ui.open).toHaveBeenCalledExactlyOnceWith(source);
  expect(ui.run).not.toHaveBeenCalled();
  await view.unmount();
});

it("corrects a transfer to make, once its sheet has left: Autre montant (AC-03)", async () => {
  const pending = () => ui.current.get("pendingTransfer", id);
  await mount(sheet({ kind: "pending", id }));
  await live(() => press("Autre montant"));
  // The same sheet as Home's, on the amount to make.
  expect(control("amount-sheet")).toMatchObject({
    title: "Autre montant",
    start: pending()?.amount,
    button: "Enregistrer",
  });
  expect(ui.close).not.toHaveBeenCalled();
  const { onDone, onClose } = control("amount-sheet") as unknown as {
    onDone: (cents: number) => Promise<void>;
    onClose: () => void;
  };
  await live(() => onDone(15000));
  expect(pending()).toMatchObject({ amount: 15000, doneAt: null });
  // Its own doing: what shows it moves. One field, so nothing is said.
  expect(ui.own).toHaveBeenCalledOnce();
  expect(ui.show).not.toHaveBeenCalled();
  await live(onClose);
  expect(ui.close).toHaveBeenCalledOnce();
  expect(ui.saved).not.toHaveBeenCalled();
});

it("a refused correction stays in its sheet, which says why (AC-03)", async () => {
  await mount(sheet({ kind: "pending", id }));
  await live(() => press("Autre montant"));
  const { onDone } = control("amount-sheet") as unknown as {
    onDone: (cents: number) => Promise<void>;
  };
  ui.run.mockResolvedValueOnce({ error: "conflict", message: "Trop tard" });
  await expect(onDone(15000)).rejects.toThrow("Trop tard");
  expect(ui.close).not.toHaveBeenCalled();
});

it("keeps an exact amount for a pot's month, with its undo (AC-57)", async () => {
  const { voyage } = X.pots;
  const view = await mount(sheet({ kind: "monthly", id: voyage }));
  const line = () => ledger.get("line", X.lines.voyage)?.amount;
  // As it is: nothing to keep.
  expect(control(`Garder 200${NBSP}€`).disabled).toBe(true);
  for (const key of ["2", "3", "5"]) await live(() => press(key));
  const keep = control(`Garder 235${NBSP}€`);
  expect(keep.disabled).toBe(false);
  expect(control("result").sentence).toContain("de moins à dépenser par mois");
  await live(() => keep.onPress());
  expect(line()).toBe(23500);
  expect(ui.kept).toHaveBeenCalledOnce();
  expect(ui.close).toHaveBeenCalledOnce();
  await live(() => ui.show.mock.calls[0]?.[0].action.onPress());
  expect(line()).toBe(20000);
  await view.unmount();
});

it("lets a savings account with every euro in its pots receive, not send", async () => {
  ledger.ok({
    type: "transaction.upsert",
    id: newId(),
    body: {
      type: "transfer",
      accountId: bank,
      toAccountId: bank,
      potId: null,
      toPotId: X.pots.voyage,
      amount: 20332,
      date: W.today,
    },
  });
  ui.state = ledger.state;
  const view = await mount(sheet({ kind: "transfer", draft }));
  const labels = (side: string) => control(side).options.map((o) => o.label);
  expect(labels("Vers")).toContain("Livret A, sans poche");
  expect(labels("De")).not.toContain("Livret A, sans poche");
  await view.unmount();
});

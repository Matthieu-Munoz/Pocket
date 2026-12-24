// A sync never interrupts (Review Focus 2, ledger Y11): Add is open on the
// example world's store, 42 typed on the keypad; a pull lands a row from the
// other device and bumps the store's version. The amount stays, Add stays on
// its screen and doesn't leave; on screen 2 the open line picker stays open
// through the next pull. The store and `useStoreData` are the app's own; the
// controls are recorders (their last props).
import {
  formatMoney,
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { type ReactNode, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ids, upsertBody } from "@/data/test-fixtures";
import { live, mount } from "@/test/live-render";
import { firstMonthStore } from "../home/first-month-store";
import { type WorldStore, worldStore } from "../home/test-store";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  world: null as WorldStore | null,
  props: {} as Record<string, Props>,
  pickers: 0,
  left: [] as string[],
  haptics: [] as string[],
  messages: [] as string[],
  saved: [] as {
    type?: string;
    amount: number;
    lineId: string | null;
    tags?: string[];
  }[],
  /** The system back's handlers, newest last (BackHandler calls them so). */
  backs: [] as (() => boolean)[],
  canGoBack: true,
  /** AppState's handlers: the app going to the background. */
  app: [] as ((state: string) => void)[],
  /** What the phone kept of Add (kept-draft.ts). */
  kept: null as unknown,
  undone: [] as string[],
  offline: false,
  /** The store's answer to the save, held until the test gives it. */
  answer: null as (() => Promise<void>) | null,
}));
const record = (name: string) => (p: Props) => {
  seen.props[name] = p;
  return null;
};

vi.mock("@/data/local-store/device", () => ({
  localController: () => {
    if (!seen.world) throw new Error("no store");
    return seen.world.controller;
  },
  setLocalSession: () => {},
}));
vi.mock("@/data/today", () => ({
  deviceToday: () => "2026-12-10",
  correctedNow: () => new Date("2026-12-10T18:00:00.000Z"),
}));
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  const BackHandler = {
    addEventListener: (_: string, fn: () => boolean) => {
      seen.backs.push(fn);
      return {
        remove() {
          seen.backs = seen.backs.filter((b) => b !== fn);
        },
      };
    },
  };
  const AppState = {
    addEventListener: (_: string, fn: (state: string) => void) => {
      seen.app.push(fn);
      return {
        remove() {
          seen.app = seen.app.filter((a) => a !== fn);
        },
      };
    },
  };
  return { ...reactNative, AppState, BackHandler };
});
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  const left = (how: string) => () => {
    seen.left.push(how);
  };
  return {
    router: {
      back: left("back"),
      dismissTo: left("dismissTo"),
      replace: left("replace"),
      canGoBack: () => seen.canGoBack,
    },
    useIsFocused: () => true,
    useFocusEffect: (fn: () => void) => useEffect(fn, [fn]),
    useNavigation: () => ({ getState: () => undefined, dispatch: () => {} }),
    usePreventRemove: () => {},
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../home/writes", () => ({
  writes: {
    saveTransaction: (_id: string, body: (typeof seen.saved)[number]) => {
      seen.saved.push(body);
      return (seen.answer?.() ?? Promise.resolve()).then(() => ({
        queuedOffline: seen.offline,
      }));
    },
    deleteTransaction: async (id: string) => {
      seen.undone.push(id);
    },
  },
}));
vi.mock("../system/haptics", () => ({
  haptic: (name: string) => {
    seen.haptics.push(name);
  },
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({
    show: (s: { message: string; action?: Props }) => {
      seen.messages.push(s.message);
      seen.props.snackbar = s;
    },
  }),
  useSnackbarHeight: () => 0,
}));
vi.mock("../system/useReducedMotion", () => ({ useReducedMotion: () => true }));
vi.mock("../system/Screen", () => ({
  useSheetKeyboard: () => ({ keyboard: 0, ref: { current: null } }),
}));
const nothing = () => null;
vi.mock("../system/Chip", () => ({ Chip: nothing }));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/IconButton", () => ({ IconButton: nothing }));
vi.mock("../system/SegmentedButtons", () => ({ SegmentedButtons: nothing }));
vi.mock("../system/SelectField", () => ({ SelectField: nothing }));
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("./PotAvatar", () => ({ PotAvatar: nothing }));
vi.mock("./EmojiSheet", () => ({ EmojiSheet: record("emoji") }));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: String }));
vi.mock("./NewLineSheet", () => ({ NewLineSheet: record("newLine") }));
vi.mock("./kept-draft-device", () => ({
  openPocketId: () => "pocket",
  keptDraft: {
    keep: async (k: unknown) => {
      seen.kept = k;
    },
    clear: async () => {
      seen.kept = null;
    },
    read: async () => seen.kept,
  },
}));
vi.mock("./AmountEntry", () => ({ AmountEntry: record("amount") }));
vi.mock("./Keypad", () => ({ Keypad: record("keypad") }));
vi.mock("./WhatStep", () => ({ WhatStep: record("what") }));
vi.mock("../system/ConfirmDialog", () => ({
  DiscardDialog: record("discard"),
}));
vi.mock("./sheets", () => ({
  AccountPickerSheet: nothing,
  DateSheet: record("date"),
  OptionsSheet: record("options"),
  PotPickerSheet: nothing,
  // One instance per opening: a remount would count a second one.
  LinePickerSheet: (p: Props) => {
    useState(() => {
      seen.pickers += 1;
      return null;
    });
    seen.props.picker = p;
    return null;
  },
}));

const { AddScreen } = await import("./AddScreen");
const { addIntentPath } = await import("./deep-link");
const { snackbarPanels } = await import("../system/snackbar/panel");
const { keypadHeight } = await import("./keypad-size");
const { device } = await import("@/test/native-host");

const TODAY = "2026-12-10" as IsoDate;
const FORTY_TWO = formatMoney(4200, { centsMode: "always" });
let pulled = 0;

/** A row from the other device, as a pull lands it: the store's version moves. */
async function pull() {
  const store = seen.world?.store;
  if (!store) throw new Error("no store");
  const before = seen.world?.controller.getStateVersion();
  await live(() =>
    store.run({
      type: "transaction.upsert",
      id: `01939a00-0000-7000-8000-0000000d${String(++pulled).padStart(4, "0")}` as Id,
      body: upsertBody({ date: TODAY, lineId: ids.lines.courses, amount: 900 }),
    }),
  );
  expect(seen.world?.controller.getStateVersion()).not.toBe(before);
}

function props(name: string): Props {
  const p = seen.props[name];
  if (!p) throw new Error(`no ${name}`);
  return p;
}
const call = (name: string, fn: string, ...args: unknown[]) =>
  live(() => (props(name)[fn] as (...a: unknown[]) => void)(...args));

beforeEach(async () => {
  seen.world = await worldStore(TODAY);
  seen.props = {};
  seen.pickers = 0;
  seen.left = [];
  seen.haptics = [];
  seen.messages = [];
  seen.saved = [];
  seen.backs = [];
  seen.canGoBack = true;
  seen.answer = null;
  seen.app = [];
  seen.kept = null;
  seen.undone = [];
  seen.offline = false;
});

describe("Add under a sync (Y11)", () => {
  it("only sends accepted keypad edits to the moving figure, clearing on paste", async () => {
    const root = await mount(<AddScreen params={{}} />);
    expect(props("amount").edit).toBeFalsy();
    await call("keypad", "onKey", "4");
    await call("keypad", "onKey", "00");
    const edit = props("amount").edit;
    expect(edit).toMatchObject({ from: "4", to: "400" });
    await pull();
    expect(props("amount").edit).toBe(edit);
    await call("keypad", "onKey", "back");
    // A completion queued on the UI thread before backspace can't erase
    // the newer transition (or write its previous value back to the draft).
    await call("amount", "onSettled", edit);
    expect(props("amount").text).toBe("40");
    expect(props("amount").edit).toMatchObject({ from: "400", to: "40" });
    await call("amount", "onPaste", "42");
    expect(props("amount").text).toBe("42");
    expect(props("amount").edit).toBeFalsy();
    await call("keypad", "onKey", "clear");
    expect(props("amount").edit).toMatchObject({ from: "42", to: "" });
    await root.unmount();
  });

  it("keeps the typed amount on screen 1 and stays", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await call("keypad", "onKey", "4");
    await call("keypad", "onKey", "2");
    expect(props("amount").text).toBe("42");

    await pull();

    expect(props("amount").text).toBe("42");
    expect(seen.props.what).toBeUndefined();
    expect(seen.left).toEqual([]);
    await root.unmount();
  });

  it("keeps screen 2 and its open line picker through a pull", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await call("keypad", "onKey", "4");
    await call("keypad", "onKey", "2");
    await call("keypad", "onSave");
    expect(props("what").amount).toBe(FORTY_TWO);
    const all = props("what").onAllLines as (() => void) | null;
    expect(all).not.toBeNull();
    await live(() => all?.());
    await call("picker", "onQuery", "Cou");
    expect(seen.pickers).toBe(1);

    await pull();

    expect(seen.pickers).toBe(1);
    expect(props("picker").query).toBe("Cou");
    expect(props("what").amount).toBe(FORTY_TWO);
    expect(seen.left).toEqual([]);
    await root.unmount();
  });
});

// G-6: two presses handled before one render. The handlers are the ones the
// last render gave, all called in the same batch, as the phone does when its
// JS thread is late: `4321,20` was saved `421,20`.
describe("Add under fast keys (G-6)", () => {
  const press = (keys: string[]) => {
    const onKey = props("keypad").onKey as (k: string) => void;
    for (const k of keys) onKey(k);
  };
  type Row = { key: string; pick: { kind: string; lineId?: string } };

  it("counts every key pressed before a render", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await live(() => press(["4", "3", "2", "1", ",", "2", "0"]));
    expect(props("amount").text).toBe("4321,20");
    await live(() => press(["back", "back", "5"]));
    expect(props("amount").text).toBe("4321,5");
    expect(seen.haptics).toEqual([]);
    await root.unmount();
  });

  it("refuses a key by what was really typed before it", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await live(() => press(["1", ",", "2", "3", "4"]));
    expect(props("amount").text).toBe("1,23");
    expect(seen.haptics).toEqual(["reject"]);
    await live(() => press(["clear", "1", "2", "3", "4", "5", "6"]));
    expect(props("amount").text).toBe("12345");
    expect(seen.haptics).toEqual(["reject", "longPress", "reject"]);
    expect(props("amount").helper).toContain("99");
    await root.unmount();
  });

  it("goes on and saves with the last key in", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await live(() => {
      press(["9", "0", "2", ",", "0", "2"]);
      (props("keypad").onSave as () => void)();
    });
    expect(props("what").amount).toBe(
      formatMoney(90202, { centsMode: "always" }),
    );
    const onRow = props("what").onRow as (r: Row) => void;
    const rows = props("what").rows as Row[];
    await live(() => {
      for (const r of rows.slice(0, 2)) onRow(r);
    });
    // The first row tapped is the one saved, once.
    expect(seen.saved.map((b) => b.amount)).toEqual([90202]);
    expect(seen.saved[0]?.lineId).toBe(rows[0]?.pick.lineId ?? null);
    await root.unmount();
  });

  it("saves from the keypad with the last key in, and nothing typed after", async () => {
    const root = await mount(
      <AddScreen params={{ line: ids.lines.courses }} />,
    );
    await live(() => {
      press(["4", "2"]);
      (props("keypad").onSave as () => void)();
      press(["7"]);
    });
    expect(seen.saved.map((b) => b.amount)).toEqual([4200]);
    expect(props("amount").text).toBe("42");
    await root.unmount();
  });

  it("a refused paste saves nothing and goes no further until the next key (KD3)", async () => {
    // A known line: the tall key saves. No line: it goes on.
    for (const params of [{ line: ids.lines.courses }, {}]) {
      seen.saved = [];
      seen.props = {};
      const root = await mount(<AddScreen params={params} />);
      await live(() => press(["4", "2"]));
      await call("amount", "onPaste", "bonjour");
      expect(props("amount")).toMatchObject({
        text: "42",
        error: "Indique un montant",
      });
      await call("keypad", "onSave");
      await call("amount", "onEnter");
      expect(seen.saved).toEqual([]);
      expect(seen.props.what).toBeUndefined();
      expect(props("amount").error).toBe("Indique un montant");
      await call("keypad", "onKey", "5");
      expect(props("amount")).toMatchObject({ text: "425", error: null });
      await call("keypad", "onSave");
      if (params.line) expect(seen.saved.map((b) => b.amount)).toEqual([42500]);
      else expect(props("what").amount).toMatch(/^425,00/);
      await root.unmount();
    }
  });

  it("takes the keyboard's action key on what was just typed", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await live(() => {
      press(["5"]);
      (props("keypad").onSave as () => void)();
    });
    await live(() => {
      const { onQuery, onSubmitQuery } = props("what") as {
        onQuery: (q: string) => void;
        onSubmitQuery: () => void;
      };
      onQuery("Pressing");
      onSubmitQuery();
    });
    expect(seen.saved).toEqual([
      expect.objectContaining({ amount: 500, name: "Pressing" }),
    ]);
    await root.unmount();
  });

  it("keeps two tags added before a render", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await live(() => {
      press(["5"]);
      (props("keypad").onSave as () => void)();
    });
    const chips = props("what").options as {
      key: string;
      onPress: () => void;
    }[];
    await live(() => chips.find((c) => c.key === "tags")?.onPress());
    const onTags = props("options").onTags as (
      change: (tags: string[]) => string[],
    ) => void;
    await live(() => {
      onTags((t) => [...t, "vacances"]);
      onTags((t) => [...t, "train"]);
    });
    expect(props("options").tags).toEqual(["vacances", "train"]);
    await root.unmount();
  });
});

// The motion round, AS10: one haptic per save, once the store has answered.
describe("Add's save says it once", () => {
  const typed = async () => {
    const root = await mount(
      <AddScreen params={{ line: ids.lines.courses }} />,
    );
    await call("keypad", "onKey", "4");
    return root;
  };

  it("confirms after the write is accepted, not before", async () => {
    let accept = () => {};
    seen.answer = () =>
      new Promise((resolve) => {
        accept = resolve;
      });
    const root = await typed();
    await call("keypad", "onSave");
    expect(seen.saved).toHaveLength(1);
    expect(seen.haptics).toEqual([]);
    await live(() => accept());
    expect(seen.haptics).toEqual(["confirm"]);
    expect(seen.left).toEqual(["back"]);
    await root.unmount();
  });

  // The tapped line may save on its own account: the other rows named theirs
  // at once, and the list grew under the thumb (seen on the emulator).
  it("keeps every row as it was tapped while the save is held", async () => {
    let settle = () => {};
    seen.answer = () =>
      new Promise<void>((resolve) => {
        settle = resolve;
      });
    const root = await mount(<AddScreen params={{}} />);
    await call("keypad", "onKey", "4");
    await call("keypad", "onSave");
    type Row = { key: string; subtitle: string | null };
    const rows = () => props("what").rows as Row[];
    const read = () => rows().map((r) => [r.key, r.subtitle]);
    const before = read();
    const other = rows().find((r) => r.subtitle !== null);
    if (!other) throw new Error("no row saves on another account");
    await call("what", "onRow", other);
    expect(props("what").saving).toBe(true);
    expect(seen.saved).toHaveLength(1);
    expect(read()).toEqual(before);
    await live(() => settle());
    await root.unmount();
  });

  it("rejects a failed save, without a confirm, and stays", async () => {
    seen.answer = () => Promise.reject(new Error("Ligne introuvable"));
    const root = await typed();
    await call("keypad", "onSave");
    expect(seen.haptics).toEqual(["reject"]);
    expect(props("amount").error).toBe("Ligne introuvable");
    expect(seen.left).toEqual([]);
    await root.unmount();
  });

  it("rejects a save refused before the write", async () => {
    const root = await mount(
      <AddScreen params={{ line: ids.lines.courses }} />,
    );
    await call("keypad", "onSave");
    expect(seen.saved).toEqual([]);
    expect(seen.haptics).toEqual(["reject"]);
    await root.unmount();
  });
});

// G-31: what is pressed right after something else reads the newest draft and
// the newest step, not the last render's.
describe("Add right after a press (G-31)", () => {
  const press = (keys: string[]) => {
    const onKey = props("keypad").onKey as (k: string) => void;
    for (const k of keys) onKey(k);
  };
  const next = () => (props("keypad").onSave as () => void)();
  /** The system back: true when Add took it, false when the screen pops. */
  const systemBack = () => seen.backs.at(-1)?.() ?? false;

  it("takes no digit once Suivant is pressed", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await live(() => {
      press(["4", "2"]);
      next();
      press(["7", "back", "clear"]);
    });
    expect(props("what").amount).toBe(FORTY_TWO);
    expect(seen.haptics).toEqual([]);
    await root.unmount();
  });

  it("takes digits again once back on the amount", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await live(() => {
      press(["4"]);
      next();
    });
    await live(() => {
      expect(systemBack()).toBe(true);
      press(["2"]);
    });
    expect(props("amount").text).toBe("42");
    await root.unmount();
  });

  it("toggles Remboursement on the newest draft", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await live(() => {
      press(["5"]);
      next();
    });
    type Chip = { key: string; selected?: boolean; onPress: () => void };
    const refund = () =>
      (props("what").options as Chip[]).find((c) => c.key === "refund");
    await live(() => {
      const chip = refund();
      chip?.onPress();
      chip?.onPress();
    });
    expect(refund()?.selected).toBe(false);
    await live(() => refund()?.onPress());
    expect(refund()?.selected).toBe(true);
    await root.unmount();
  });

  it("asks before dropping a key typed just before the system back", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await live(() => {
      press(["5"]);
      expect(systemBack()).toBe(true);
    });
    expect(seen.props.discard).toBeDefined();
    expect(seen.left).toEqual([]);
    await call("discard", "onDiscard");
    expect(seen.left).toEqual(["back"]);
    await root.unmount();
  });

  it("lets the system back pop Add when there is nothing to lose", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await live(() => {
      press(["5", "back"]);
      expect(systemBack()).toBe(false);
    });
    expect(seen.props.discard).toBeUndefined();
    await root.unmount();
  });

  it("doesn't ask, nor pop a second screen, once the save has begun", async () => {
    const root = await mount(
      <AddScreen params={{ line: ids.lines.courses }} />,
    );
    await live(() => {
      press(["4", "2"]);
      next();
      expect(systemBack()).toBe(true);
    });
    expect(seen.props.discard).toBeUndefined();
    expect(seen.saved.map((b) => b.amount)).toEqual([4200]);
    expect(seen.left).toEqual(["back"]);
    await root.unmount();
  });
});

// G-7: the snackbar of the save before lay over `,`, `0`, `00` and →.
describe("Add's bottom panel (G-7)", () => {
  const lay = (name: string, fn: string, height: number) =>
    call(name, fn, { nativeEvent: { layout: { height } } });

  // G-34: without a panel the snackbar lies over the dock, _Annuler_ on the
  // Add button.
  it("puts the snackbar above the keypad before it is laid out", async () => {
    const root = await mount(<AddScreen params={{}} />);
    expect(snackbarPanels.get()?.height).toBe(
      keypadHeight({ window: device.height, bottomInset: 0 }),
    );
    await lay("keypad", "onLayout", 368);
    expect(snackbarPanels.get()?.height).toBe(368);
    await root.unmount();
    expect(snackbarPanels.get()).toBeNull();
  });

  it("puts the snackbar above the keypad, then above screen 2's options", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await lay("keypad", "onLayout", 368);
    expect(snackbarPanels.get()?.height).toBe(368);
    await call("keypad", "onKey", "5");
    await call("keypad", "onSave");
    // Until screen 2 is laid out the snackbar stays where it was.
    expect(snackbarPanels.get()?.height).toBe(368);
    await lay("what", "onPanelLayout", 76);
    expect(snackbarPanels.get()).toEqual({
      height: 76,
      rides: true,
      behind: 0,
    });
    await root.unmount();
    expect(snackbarPanels.get()).toBeNull();
  });
});

// Owner round 4 (add.md § States): the month started from the balances on
// 10 December. A date before it changes nothing, and Add says so as soon as
// the date chip's day is picked.
describe("Add on a date before the month's start", () => {
  const info = async () => {
    const { render, View } = await import("@/test/native-host");
    return render(<View>{props("what").info as ReactNode}</View>)
      .nodes.filter((n) => n.type === "Text")
      .map((n) => n.text.replace(/[\u00a0\u202f]/g, " "));
  };

  it("announces the closed counting month only while it applies", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await call("keypad", "onKey", "5");
    await call("keypad", "onSave");
    expect(await info()).toEqual([]);
    const chips = props("what").options as {
      key: string;
      onPress: () => void;
    }[];
    await live(() => chips.find((c) => c.key === "date")?.onPress());
    await call("date", "onPick", "2026-11-04");
    expect(await info()).toEqual([
      "Octobre est clôturé. La différence sera reportée sur décembre.",
    ]);
    await call("date", "onPick", TODAY);
    expect(await info()).toEqual([]);
    await root.unmount();
  });

  it("says it on the date's change, and no more once the date is back", async () => {
    const world = await firstMonthStore(TODAY);
    await world.api.monthBegin({ body: world.untouched(TODAY) });
    seen.world = world;
    const root = await mount(<AddScreen params={{}} />);
    await call("keypad", "onKey", "5");
    await call("keypad", "onSave");
    expect(await info()).toEqual([]);
    const chips = props("what").options as {
      key: string;
      onPress: () => void;
    }[];
    await live(() => chips.find((c) => c.key === "date")?.onPress());
    await call("date", "onPick", "2026-12-09");
    expect(await info()).toEqual([
      "Avant le 10 décembre, c’est déjà dans tes soldes : ni ton reste à dépenser ni tes comptes ne changent.",
    ]);
    await call("date", "onPick", TODAY);
    expect(await info()).toEqual([]);
    await root.unmount();
  });

  it("drops the pot's sentence: such a row gets no repay", async () => {
    const world = await firstMonthStore(TODAY);
    await world.api.monthBegin({ body: world.untouched(TODAY) });
    seen.world = world;
    const pot = newId();
    await world.api.potsCreate({
      body: {
        id: pot,
        accountId: world.ids.livret,
        name: "Voyage",
        icon: "savings",
        startingBalance: 50000,
      } as never,
    });
    const id = newId();
    world.wait();
    await world.store.run({
      type: "transaction.upsert",
      id,
      body: upsertBody({
        date: TODAY,
        accountId: world.ids.courant,
        lineId: null,
        paidFromPotId: pot,
      }),
    });
    const root = await mount(<AddScreen params={{ edit: id }} />);
    expect((await info()).join()).toContain("Voyage");
    const chips = props("what").options as {
      key: string;
      onPress: () => void;
    }[];
    await live(() => chips.find((c) => c.key === "date")?.onPress());
    await call("date", "onPick", "2026-12-09");
    const said = await info();
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/^Avant le 10 décembre/);
    await root.unmount();
  });

  it("names the line's rest by the store's clock, on a phone whose own is late", async () => {
    const world = await firstMonthStore(TODAY);
    await world.api.monthBegin({ body: world.untouched(TODAY) });
    seen.world = world;
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-12-09T18:00:00.000Z"),
    });
    try {
      const root = await mount(<AddScreen params={{}} />);
      await call("keypad", "onKey", "5");
      await call("keypad", "onSave");
      const rows = props("what").rows as {
        key: string;
        pick: { lineId?: string };
      }[];
      const courses = rows.find((r) => r.pick?.lineId === world.ids.courses);
      await call("what", "onRow", courses);
      expect(seen.messages[0]).toMatch(/^Courses\s: reste 247,00/);
      await root.unmount();
    } finally {
      vi.useRealTimers();
    }
  });
});

type AnyRow = {
  key: string;
  named: boolean;
  selected: boolean;
  pick: { kind: string; name?: string; memory?: { lineId: Id | null } };
};
const rowsNow = () => props("what").rows as AnyRow[];
const typeAndGo = async (...keys: string[]) => {
  for (const k of keys) await call("keypad", "onKey", k);
  await call("keypad", "onSave");
};
const toBackground = () =>
  live(() => {
    for (const fn of seen.app) fn("background");
  });

describe("Add is there again after Android closed the app (AN-40)", () => {
  it("keeps what is typed in the background, brings it back, forgets it once abandoned", async () => {
    const first = await mount(<AddScreen params={{ via: "shortcut" }} />);
    await call("keypad", "onKey", "4");
    await call("keypad", "onKey", "2");
    await toBackground();
    expect(seen.kept).toMatchObject({
      pocketId: "pocket",
      today: TODAY,
      draft: { amount: "42" },
    });
    await first.unmount();

    const again = await mount(<AddScreen params={{ via: "shortcut" }} />);
    expect(props("amount").text).toBe("42");
    await live(() => {
      seen.backs.at(-1)?.();
    });
    await call("discard", "onDiscard");
    expect(seen.kept).toBeNull();
    await again.unmount();
  });

  it("forgets it once saved, and never brings it into an Add opened for something", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await typeAndGo("4", "2");
    await toBackground();
    expect(seen.kept).not.toBeNull();
    const kept = seen.kept;
    await live(() =>
      (props("what").onRow as (r: AnyRow) => void)(rowsNow()[0] as AnyRow),
    );
    expect(seen.saved).toHaveLength(1);
    expect(seen.kept).toBeNull();
    await root.unmount();

    seen.kept = kept;
    const onLine = await mount(
      <AddScreen params={{ line: ids.lines.courses }} />,
    );
    expect(props("amount").text).toBe("");
    await onLine.unmount();
  });

  it("keeps nothing of an empty Add", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await toBackground();
    expect(seen.kept).toBeNull();
    await root.unmount();
  });
});

describe("Add makes, moves and pays back (actions round)", () => {
  it("offline, the notice undoes the save (LG-30)", async () => {
    seen.offline = true;
    const root = await mount(<AddScreen params={{}} />);
    await typeAndGo("4", "2");
    await live(() =>
      (props("what").onRow as (r: AnyRow) => void)(rowsNow()[0] as AnyRow),
    );
    expect(seen.messages).toEqual([
      "Enregistrée sur le téléphone. Envoi dès que possible.",
    ]);
    const action = props("snackbar").action as
      | { label: string; onPress: () => void }
      | undefined;
    expect(action?.label).toBe("Annuler");
    await live(() => action?.onPress());
    expect(seen.undone).toHaveLength(1);
    await root.unmount();
  });

  it("_Ligne…_ on a name marks its line, and the pick saves that name on the other (LG-14)", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await typeAndGo("4", "2");
    const named = {
      key: "name:carrefour",
      named: true,
      selected: false,
      avatar: { kind: "unplanned", emoji: null },
      pick: {
        kind: "name",
        name: "Carrefour",
        memory: { lineId: ids.lines.courses, emoji: null, accountId: null },
      },
    };
    await live(() => (props("what").onLine as (r: unknown) => void)(named));
    expect(props("picker").selectedId).toBe(ids.lines.courses);
    const sections = props("picker").sections as {
      rows: { line: { id: Id; kind: string } }[];
    }[];
    const other = sections
      .flatMap((s) => s.rows)
      .find((r) => r.line.id !== ids.lines.courses);
    await call("picker", "onPick", other);
    expect(seen.saved).toEqual([
      expect.objectContaining({ name: "Carrefour", lineId: other?.line.id }),
    ]);
    await root.unmount();
  });

  it("a line that isn't there is made over it, then the expense goes on it (LG-17)", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await typeAndGo("4", "2");
    await live(() => (props("what").onAllLines as () => void)());
    await call("picker", "onQuery", "Pressing");
    const create = props("picker").create as {
      label: string;
      onPress: () => void;
    };
    expect(create.label).toMatch(/^Créer la ligne «.Pressing.»$/);
    await call("picker", "onClose");
    await live(create.onPress);
    expect(props("newLine").start).toMatchObject({
      name: "Pressing",
      kind: "spending",
      startMonth: "2026-12",
    });
    expect(seen.saved).toEqual([]);
    // The sheet wrote it: the screens hear of it after.
    const id = newId();
    await live(async () => {
      const store = seen.world?.store;
      const like = store?.state.get("line", ids.lines.courses);
      if (!store || !like) throw new Error("no store");
      await store.run({
        type: "line.create",
        body: {
          id,
          groupId: like.groupId,
          name: "Pressing",
          kind: "spending",
          amount: 3000,
          frequency: "monthly",
          weekDay: null,
          anchorMonth: null,
          dueDay: null,
          startMonth: like.startMonth,
          endMonth: null,
          automatic: false,
          subscription: false,
          rollover: false,
          defaultAccountId: null,
          potId: null,
          paidFromPotId: null,
          loanAccountId: null,
          instalmentTotal: null,
          instalmentCount: null,
        },
      });
      (props("newLine").onMade as (id: Id) => void)(id);
    });
    expect(seen.saved.map((b) => [b.amount, b.lineId])).toEqual([[4200, id]]);
    await root.unmount();
  });

  it("_Rembourser_ opens on what it is; a row selects, Enregistrer saves (LG-57)", async () => {
    // From the world itself: the screens' data is memoized by version, which
    // two tests' stores share.
    const bought = exampleIds.transactions.coursesMardi;
    const amount = exampleWorld.transactions.find((t) => t.id === bought)
      ?.amount as number;
    const root = await mount(<AddScreen params={{ refund: bought }} />);
    expect(props("what").amount).toBe(
      formatMoney(amount, { centsMode: "always" }),
    );
    expect(rowsNow().find((r) => r.selected)?.key).toBe(
      `line:${ids.lines.courses}`,
    );
    const other = rowsNow().find((r) => !r.selected && r.pick.kind === "line");
    await live(() => (props("what").onRow as (r: unknown) => void)(other));
    expect(seen.saved).toEqual([]);
    const save = props("what").save as { label: string; onPress: () => void };
    expect(save.label).toBe("Enregistrer");
    await live(save.onPress);
    expect(seen.saved).toEqual([
      expect.objectContaining({ type: "refund", amount }),
    ]);
    await root.unmount();
  });

  it("a purchase gone meanwhile opens a plain Add", async () => {
    const root = await mount(<AddScreen params={{ refund: newId() }} />);
    expect(props("amount").text).toBe("");
    await call("keypad", "onKey", "4");
    expect(props("amount").text).toBe("4");
    await root.unmount();
  });
});

it("a shared text opens Add on its amount, over no draft kept from before (SY-76)", async () => {
  const link = `pocket://ajouter?texte=${encodeURIComponent("CB 12,90 EUR Boulangerie")}`;
  const share = /share=(\d+)/.exec(addIntentPath(link))?.[1];
  const root = await mount(<AddScreen params={{ share, via: "shortcut" }} />);
  expect(props("amount").text).toBe("12,90");
  // Nothing is saved by the link itself.
  expect(seen.saved).toEqual([]);
  // It is typed now: another link leaves it alone.
  expect(addIntentPath("pocket://ajouter?type=income")).toBe("");
  await root.unmount();
});

describe("a purchase with no date (_Sans date fixe_)", () => {
  const DEC = "2026-12" as MonthKey;
  const barber = async (over = {}) => {
    const made = await seen.world?.store.run<"line.create">({
      type: "line.create",
      body: {
        groupId: ids.groups.courses,
        name: "Barbier",
        kind: "spending",
        amount: 2500,
        frequency: "once",
        anchorMonth: DEC,
        startMonth: DEC,
        undated: true,
        ...over,
      },
    });
    if (!made || "error" in made) throw new Error("not made");
    return made.result.id;
  };

  it("opened on it, its amount is there; a typed one is kept", async () => {
    const line = await barber();
    const root = await mount(<AddScreen params={{ line }} />);
    expect(props("amount")).toMatchObject({ text: "", prefill: 2500 });
    await call("keypad", "onSave");
    expect(seen.saved[0]).toMatchObject({ lineId: line, amount: 2500 });
    await root.unmount();
  });

  it("from Clôture, the amount of the month its day is in", async () => {
    const NOV = "2026-11" as MonthKey;
    const line = await barber({ anchorMonth: NOV, startMonth: NOV });
    // The screens' data is memoized by version, which the test before shares.
    await pull();
    await pull();
    const params = { line, date: "2026-12-04" };
    const root = await mount(<AddScreen params={params} />);
    expect(props("amount").prefill).toBe(2500);
    await root.unmount();
  });

  it("made, it fills nothing", async () => {
    const line = await barber();
    await seen.world?.store.run({
      type: "transaction.upsert",
      id: newId(),
      body: upsertBody({ date: TODAY, lineId: line, amount: 2200 }),
    });
    const root = await mount(<AddScreen params={{ line }} />);
    expect(props("amount").prefill).toBeNull();
    await root.unmount();
  });

  it("_à prévoir…_ takes what was typed to a line of January", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await typeAndGo("2", "5");
    await call("what", "onQuery", "Coiffeur ");
    const date = async () => {
      const chips = props("what").options as {
        key: string;
        onPress: () => void;
      }[];
      await live(() => chips.find((c) => c.key === "date")?.onPress());
    };
    await date();
    await call("date", "onPlanAhead");
    expect(props("newLine").start).toMatchObject({
      undated: true,
      name: "Coiffeur",
      amount: 2500,
      startMonth: "2027-01",
    });
    // Cancelled, Add is as it was.
    await call("newLine", "onClose");
    expect(seen.left).toEqual([]);
    expect(props("what").query).toBe("Coiffeur ");
    expect(props("what").amount).toMatch(/^25/);
    // Made, Add leaves with nothing spent.
    await date();
    await call("date", "onPlanAhead");
    const made = await barber();
    const sheet = props("newLine");
    await live(() => {
      (sheet.onClose as () => void)();
      (sheet.onMade as (id: Id) => void)(made);
    });
    await live(() => vi.waitFor(() => expect(seen.left).toEqual(["back"])));
    expect(seen.saved).toEqual([]);
    expect(seen.props.snackbar).toMatchObject({ action: { label: "Annuler" } });
    await root.unmount();
  });

  it("not on an income, a refund or an edit", async () => {
    for (const params of [
      { type: "income" as const },
      { refund: exampleIds.transactions.coursesMardi },
      { edit: exampleIds.transactions.coursesMardi },
    ]) {
      const root = await mount(<AddScreen params={params} />);
      if (params.type) await typeAndGo("5");
      const chips = props("what").options as {
        key: string;
        onPress: () => void;
      }[];
      await live(() => chips.find((c) => c.key === "date")?.onPress());
      expect(props("date").onPlanAhead).toBeNull();
      await root.unmount();
      seen.props = {};
    }
  });
});

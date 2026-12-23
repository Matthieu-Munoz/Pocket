// Add's sheets take the sheet's full width (system-components § Bottom
// sheets): the React Native content is hosted with its height from the
// content and its width from the sheet. Matching both axes sized the sheet's
// content to its own widest child, so _Plus d’options_ showed narrower than
// the screen with a wider margin on the end side.
import type { DatePickerDialogProps } from "@expo/ui/jetpack-compose";
import type { Cents, Id, IsoDate, MonthKey } from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, render } from "@/test/native-host";
import { SHEET_BOTTOM, SHEET_HANDLE, SHEET_TOP } from "../system/keyboard";
import type { PickerSection } from "./lines";

/** The views that measure themselves and the scroll areas, as last drawn. */
const drawn = vi.hoisted(() => ({
  measured: [] as ((e: unknown) => void)[],
  caps: [] as number[],
  keyboard: 0,
  choices: [] as (() => void)[],
  haptics: [] as string[],
  dialog: vi.fn((_props: DatePickerDialogProps) => null),
  /** The line list: where it was sent, the chosen row's and its own events. */
  scrolls: [] as { y: number; animated: boolean }[],
  rowY: 0,
  row: null as (() => void) | null,
  list: null as {
    onLayout?: () => void;
    onScrollBeginDrag?: () => void;
  } | null,
  half: null as boolean | null,
  search: null as ((query: string) => void) | null,
}));
vi.mock("react-native", async () => {
  const { flatten, reactNative, View } = await import("@/test/native-host");
  return {
    ...reactNative,
    Pressable: (props: Record<string, unknown>) => {
      if (
        props.accessibilityState &&
        "selected" in Object(props.accessibilityState)
      )
        drawn.choices.push(props.onPress as () => void);
      return <reactNative.Pressable {...props} />;
    },
    TextInput: { State: { currentlyFocusedInput: () => null } },
    View: (props: Record<string, unknown>) => {
      if (props.ref) {
        // The chosen row: measured within the list's content.
        (props.ref as { current: unknown }).current = {
          measureLayout: (
            within: string,
            done: (x: number, y: number) => void,
          ) => within === "content" && done(0, drawn.rowY),
        };
        drawn.row = props.onLayout as () => void;
      } else if (props.onLayout)
        drawn.measured.push(props.onLayout as () => void);
      return <View {...props} />;
    },
    ScrollView: (props: Record<string, unknown>) => {
      drawn.caps.push(Number(flatten(props.style).maxHeight));
      if (props.ref)
        (props.ref as { current: unknown }).current = {
          getInnerViewRef: () => "content",
          scrollTo: (to: { y: number; animated: boolean }) =>
            drawn.scrolls.push(to),
        };
      drawn.list = props;
      return <View {...props} />;
    },
  };
});
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => {
    drawn.haptics.push(kind);
  },
}));
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View } = await import("@/test/native-host");
  const Pass = ({ children }: { children?: ReactNode }) => (
    <View>{children}</View>
  );
  return {
    AlertDialog: Pass,
    DatePickerDialog: drawn.dialog,
    Text: Pass,
    ModalBottomSheet: (p: {
      children?: ReactNode;
      skipPartiallyExpanded?: boolean;
    }) => {
      drawn.half = !p.skipPartiallyExpanded;
      return <Pass>{p.children}</Pass>;
    },
    TextButton: Pass,
    RNHostView: ({
      matchContents,
      children,
    }: {
      matchContents?: unknown;
      children: ReactNode;
    }) => (
      <View testID="rn-host" matchContents={matchContents}>
        {children}
      </View>
    ),
  };
});
vi.mock("../system/PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
// The keyboard is down, unless a test says otherwise.
vi.mock("../system/Screen", () => ({
  useSheetKeyboard: () => ({
    keyboard: drawn.keyboard,
    up: { current: drawn.keyboard > 0 },
    ref: { current: null },
    onLayout: () => {},
    onScroll: () => {},
    onScrollBeginDrag: () => {},
  }),
}));
const nothing = () => null;
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("../pocket/MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    MoneyText: ({ cents }: { cents: number }) => (
      <Text testID="money">{String(cents)}</Text>
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: ({ label }: { label: string }) => (
      <Pressable>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../system/Chip", () => ({ Chip: nothing }));
vi.mock("../system/FieldFrame", () => ({ FieldFrame: nothing }));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/SearchField", () => ({
  SearchField: (p: { onChange: (query: string) => void }) => {
    drawn.search = p.onChange;
    return null;
  },
}));
vi.mock("../system/SelectField", () => ({ SelectField: nothing }));
vi.mock("../system/Switch", () => ({ Switch: nothing }));
// The fields record what they're given: their label, multi-line or not.
vi.mock("../system/TextField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    TextField: ({
      label,
      multiline,
    }: {
      label: string;
      multiline?: boolean;
    }) => <View testID={`field:${label}`} multiline={multiline === true} />,
  };
});
vi.mock("../system/NotesField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    NotesField: ({ label }: { label: string }) => (
      <View testID={`field:${label}`} multiline />
    ),
  };
});
vi.mock("./PotAvatar", () => ({ PotAvatar: nothing }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const {
  AddSheet,
  AccountPickerSheet,
  DateSheet,
  LinePickerSheet,
  OptionsSheet,
  raiseUntilUp,
  refocusInPlace,
} = await import("./sheets");

describe("Date quick choices on Add and Activity", () => {
  const today = "2027-01-01" as IsoDate;
  const yesterday = "2026-12-31" as IsoDate;
  async function show(value = today) {
    drawn.choices = [];
    drawn.dialog.mockClear();
    const pick = vi.fn();
    const close = vi.fn();
    const root = await mount(
      <DateSheet
        value={value}
        today={today}
        yesterday={yesterday}
        onPick={pick}
        onClose={close}
      />,
    );
    const [now, previous, other] = drawn.choices;
    return { root, pick, close, now, previous, other };
  }

  it("opens the native picker directly, cancels and reopens on the original day", async () => {
    const { root, pick, close, other } = await show(yesterday);
    expect(drawn.dialog).not.toHaveBeenCalled();
    await live(other);
    const first = drawn.dialog.mock.lastCall?.[0];
    expect(first?.initialDate).toBe(yesterday);
    expect(first?.selectableDates?.end?.getDate()).toBe(1);
    await live(() => first?.onDismissRequest());
    await live(() => first?.onDateSelected?.(new Date(today)));
    expect(pick).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    await live(other);
    const next = drawn.dialog.mock.lastCall?.[0];
    expect(next?.initialDate).toBe(yesterday);
    await live(() => next?.onDateSelected?.(new Date("2027-01-02")));
    expect(pick).not.toHaveBeenCalled();
    await live(() => {
      next?.onDateSelected?.(new Date("2026-12-15"));
      next?.onDateSelected?.(new Date(today));
    });
    expect(pick.mock.calls).toEqual([["2026-12-15"]]);
    expect(close).toHaveBeenCalledTimes(1);
    await root.unmount();
  });

  it("counts confirming today as an explicit choice even when it was the default", async () => {
    const { root, pick, close, other } = await show();
    await live(other);
    await live(() =>
      drawn.dialog.mock.lastCall?.[0].onDateSelected?.(new Date(today)),
    );
    expect(pick.mock.calls).toEqual([[today]]);
    expect(close).toHaveBeenCalledTimes(1);
    await root.unmount();
  });

  it.each([
    ["now", today, []],
    ["previous", yesterday, ["segmentTick"]],
  ] as const)(
    "keeps the %s shortcut independent of the calendar, ticking on a change",
    async (key, date, ticks) => {
      const sheet = await show();
      drawn.haptics = [];
      await live(sheet[key]);
      expect(drawn.haptics).toEqual(ticks);
      expect(sheet.pick.mock.calls).toEqual([[date]]);
      expect(sheet.close).toHaveBeenCalledTimes(1);
      expect(drawn.dialog).not.toHaveBeenCalled();
      await sheet.root.unmount();
    },
  );
});

// _Description_ and _Étiquettes_ open _Plus d’options_ with their field
// focused (`autoFocus`), but the field focused before the sheet's window had
// focus and Android dropped the keyboard request: the field was focused, the
// keyboard stayed down (emulator, 360 dp, 100 % and 200 %). Once the sheet is
// open the field asks again, every so often, until the keyboard is up.
describe("raiseUntilUp", () => {
  it("asks again until the keyboard is up, then stops", () => {
    vi.useFakeTimers();
    let up = false;
    const raise = vi.fn(() => {
      if (raise.mock.calls.length === 3) up = true;
    });
    raiseUntilUp({ raise, up: () => up, every: 150, tries: 8 });
    expect(raise).not.toHaveBeenCalled();
    vi.advanceTimersByTime(150);
    expect(raise).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    expect(raise).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it("gives up after its tries, and a cancel stops it", () => {
    vi.useFakeTimers();
    const raise = vi.fn();
    raiseUntilUp({ raise, up: () => false, every: 150, tries: 4 });
    vi.advanceTimersByTime(5000);
    expect(raise).toHaveBeenCalledTimes(4);
    const again = vi.fn();
    const cancel = raiseUntilUp({
      raise: again,
      up: () => false,
      every: 150,
      tries: 4,
    });
    vi.advanceTimersByTime(150);
    cancel();
    vi.advanceTimersByTime(5000);
    expect(again).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  // At 200 % the early focus scrolled the options under the title and cut
  // the _Description_ label: the fields go back to where they were.
  it("focuses again in place: the fields keep their scroll", () => {
    const calls: string[] = [];
    refocusInPlace({
      field: {
        blur: () => calls.push("blur"),
        focus: () => calls.push("focus"),
      },
      offset: 0,
      scrollTo: (y) => calls.push(`scroll ${y}`),
    });
    expect(calls).toEqual(["blur", "focus", "scroll 0"]);
    const none: string[] = [];
    refocusInPlace({
      field: null,
      offset: 40,
      scrollTo: (y) => none.push(`scroll ${y}`),
    });
    expect(none).toEqual([]);
  });

  it("does nothing once the keyboard is already up", () => {
    vi.useFakeTimers();
    const raise = vi.fn();
    raiseUntilUp({ raise, up: () => true, every: 150, tries: 8 });
    vi.advanceTimersByTime(5000);
    expect(raise).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe("Add's sheets", () => {
  it("host their content at the sheet's width, their height from it", () => {
    const tree = render(
      <AddSheet title="Plus d’options" onClose={() => {}}>
        {() => null}
      </AddSheet>,
    );
    const host = tree.nodes.find((n) => n.props.testID === "rn-host");
    expect(host?.props.matchContents).toEqual({ vertical: true });
    // Without a width the content was as wide as its widest row.
    expect(tree.nodes.some((n) => n.style.width === device.width)).toBe(true);
  });
});

// At 200 % the options outgrow the screen (wrapped switch labels, a
// two-line select): the fields scroll inside the sheet and _Terminé_ stays
// under them, never pushed under the navigation bar.
describe("Plus d’options", () => {
  it("scrolls its fields, Terminé below them", () => {
    device.fontScale = 2;
    const tree = render(
      <OptionsSheet
        description=""
        onDescription={() => {}}
        tags={[]}
        onTags={() => {}}
        recentTags={[]}
        refund={false}
        onRefund={() => {}}
        pot={null}
        countsFor={"2026-12" as MonthKey}
        currentMonth={"2026-12" as MonthKey}
        countsForChoices={["2026-11" as MonthKey, "2026-12" as MonthKey]}
        closedMonths={[]}
        onCountsFor={() => {}}
        focus={null}
        onClose={() => {}}
      />,
    );
    const scroll = tree.nodes.find((n) => n.props.testID === "options-fields");
    if (!scroll) throw new Error("no scrolling fields");
    expect(scroll.style.maxHeight).toBeGreaterThan(0);
    expect(scroll.style.maxHeight).toBeLessThan(device.height);
    // _Terminé_ is outside the scroll.
    const done = tree.text("Terminé");
    let at = tree.parentOf(done);
    while (at.parent !== null) {
      expect(at.id).not.toBe(scroll.id);
      at = tree.parentOf(at);
    }
  });
});

// The scroll area took 60 % of the window, or what an estimate of the title
// and the button left over the keyboard: at 200 % in a short window the
// button was pushed out. Measured, as the other two containers do.
describe.each([
  ["keyboard down", 0],
  ["keyboard up", 300],
])("what Add's sheets leave their content, %s", (_name, keyboard) => {
  const bottom = Math.max(keyboard, 48);
  async function cap(sheet: ReactNode, heights: number[]) {
    device.height = 640;
    device.fontScale = 2;
    drawn.keyboard = keyboard;
    drawn.measured = [];
    const root = await mount(sheet);
    const boxes = drawn.measured.slice(0, heights.length);
    expect(boxes.length).toBe(heights.length);
    await live(() =>
      boxes.forEach((lay, i) => {
        lay({ nativeEvent: { layout: { height: heights[i] } } });
      }),
    );
    const last = drawn.caps.at(-1);
    await root.unmount();
    drawn.keyboard = 0;
    return last;
  }

  it("is the window less the title and Terminé, measured", async () => {
    const options = (
      <OptionsSheet
        description=""
        onDescription={() => {}}
        tags={[]}
        onTags={() => {}}
        recentTags={[]}
        refund={false}
        onRefund={() => {}}
        pot={null}
        countsFor={"2026-12" as MonthKey}
        currentMonth={"2026-12" as MonthKey}
        countsForChoices={["2026-12" as MonthKey]}
        closedMonths={[]}
        onCountsFor={() => {}}
        focus={null}
        onClose={() => {}}
      />
    );
    expect(await cap(options, [96, 88])).toBe(
      640 - 24 - SHEET_TOP - SHEET_HANDLE - 96 - 88 - SHEET_BOTTOM - bottom,
    );
  });

  it("counts the line search with the title", async () => {
    const lines = (
      <LinePickerSheet
        sections={[]}
        query=""
        onQuery={() => {}}
        selectedId={null}
        onPick={() => {}}
        onClose={() => {}}
      />
    );
    expect(await cap(lines, [160])).toBe(
      640 - 24 - SHEET_TOP - SHEET_HANDLE - 160 - SHEET_BOTTOM - bottom,
    );
  });
});

// At 200 % a pot's name was clamped to one line ('Éparg…', 'Provisio…')
// beside its amount. The name wraps between words and is never clamped;
// from 130 % (`stacksAt`, as Comptes' rows) the amount goes under the name
// so the name has the row's width. The amount is always whole.
const pots = [
  {
    id: "pot-1" as Id,
    name: "Épargne générale",
    accountId: "acc-1" as Id,
    available: 408000 as Cents,
    disabled: false,
    supporting: null,
    tone: "brand" as const,
  },
  {
    id: "pot-2" as Id,
    name: "Provision assurance auto",
    accountId: "acc-1" as Id,
    available: 11668 as Cents,
    disabled: false,
    supporting: null,
    tone: "brand" as const,
  },
];

function renderOptions(over: { pot?: boolean } = {}) {
  return render(
    <OptionsSheet
      description=""
      onDescription={() => {}}
      tags={[]}
      onTags={() => {}}
      recentTags={[]}
      refund={false}
      onRefund={() => {}}
      pot={
        over.pot
          ? { pots, selectedId: "pot-1" as Id, locked: false, onPick: () => {} }
          : null
      }
      countsFor={"2026-12" as MonthKey}
      currentMonth={"2026-12" as MonthKey}
      countsForChoices={["2026-11" as MonthKey, "2026-12" as MonthKey]}
      closedMonths={[]}
      onCountsFor={() => {}}
      focus={null}
      onClose={() => {}}
    />,
  );
}

describe.each([1, Math.fround(1.3), 2])(
  "Pot rows at font scale %s",
  (scale) => {
    it("never clamp a pot's name", () => {
      device.fontScale = scale;
      const tree = renderOptions({ pot: true });
      for (const p of pots) {
        const name = tree.text(p.name);
        expect(name.props.numberOfLines).toBeUndefined();
        expect(name.props.ellipsizeMode).toBeUndefined();
      }
    });

    it("put the amount under the name from 130 %, beside it below", () => {
      device.fontScale = scale;
      const tree = renderOptions({ pot: true });
      const name = tree.text("Provision assurance auto");
      const money = tree.text("11668");
      const row = tree.nodes.find(
        (n) =>
          n.type === "Pressable" &&
          String(n.props.accessibilityLabel).startsWith("Provision"),
      );
      if (!row) throw new Error("no pot row");
      const holder = tree.commonParent(name, money);
      if (Math.round(scale * 100) >= 130) expect(holder.id).not.toBe(row.id);
      else expect(holder.id).toBe(row.id);
    });
  },
);

// The account rows of Add's _Compte_ sheet (owner round 3, item 2): a long
// name was cut to one line; its balance goes under it from 130 %.
describe.each([1, Math.fround(1.3), 2])(
  "Account rows at font scale %s",
  (scale) => {
    it("wrap a long name, the balance under it from 130 %", () => {
      device.fontScale = scale;
      const name = "Compte courant commun de la famille BNPP";
      const tree = render(
        <AccountPickerSheet
          accounts={[{ id: "a" as Id, name, balance: 92715 } as never]}
          selectedId={null}
          onPick={() => {}}
          onClose={() => {}}
        />,
      );
      const label = tree.text(name);
      expect(label.props.numberOfLines).toBeUndefined();
      const row = tree.nodes.find((n) => n.type === "Pressable");
      const holder = tree.commonParent(label, tree.text("92715"));
      if (Math.round(scale * 100) >= 130) expect(holder.id).not.toBe(row?.id);
      else expect(holder.id).toBe(row?.id);
    });
  },
);

// The description's placeholder (_Ajouter une description_) was cut at
// 200 % in a one-line field. It's the notes field the design gives it
// (pocket-controls § Text field family: Description, multi-line, 4 lines
// visible), so the placeholder and the text wrap.
describe("Plus d’options' description", () => {
  it("is a multi-line field", () => {
    device.fontScale = 2;
    const tree = renderOptions();
    const field = tree.nodes.find((n) => n.props.testID === "field:Note");
    expect(field?.props.multiline).toBe(true);
  });
});

// patterns § Pickers: a picker shows the current value selected when it
// opens, scrolled into view (LG-19). The list opened at Hors plan, the
// checked line under its fold.
describe("Toutes les lignes, on the line chosen now", () => {
  const sections = Array.from({ length: 4 }, (_, g) => ({
    group: { id: `g-${g}` as Id, name: `Groupe ${g}` },
    rows: Array.from({ length: 6 }, (_, l) => ({
      line: { id: `l-${g}-${l}` as Id, name: `Ligne ${g} ${l}` },
      planned: 1000 as Cents,
      due: false,
    })),
  })) as unknown as PickerSection[];
  const open = async (selectedId: string | null) => {
    device.height = 840;
    device.fontScale = 1;
    drawn.scrolls = [];
    drawn.row = null;
    drawn.list = null;
    drawn.rowY = 1400;
    const sheet = (query: string) => (
      <LinePickerSheet
        sections={sections}
        query={query}
        onQuery={() => {}}
        selectedId={selectedId as Id | null}
        onPick={() => {}}
        onClose={() => {}}
      />
    );
    const root = await mount(sheet(""));
    return { root, type: (query: string) => root.rerender(sheet(query)) };
  };
  const at = { y: 1400 - 72, animated: false };

  it("brings the checked line in view as it is laid out", async () => {
    const { root } = await open("l-3-5");
    await live(() => drawn.row?.());
    expect(drawn.scrolls).toEqual([at]);
    // The title is measured after: the list gets shorter, its end moves.
    await live(() => drawn.list?.onLayout?.());
    expect(drawn.scrolls).toEqual([at, at]);
    await root.unmount();
  });

  it("then leaves the list where the finger, or the search, put it", async () => {
    const { root } = await open("l-3-5");
    await live(() => drawn.row?.());
    await live(() => drawn.list?.onScrollBeginDrag?.());
    await live(() => drawn.list?.onLayout?.());
    expect(drawn.scrolls).toEqual([at]);
    await root.unmount();
    const typed = await open("l-3-5");
    await live(() => drawn.row?.());
    await live(() => drawn.search?.("Ligne 3"));
    await typed.type("Ligne 3");
    await live(() => drawn.row?.());
    await live(() => drawn.list?.onLayout?.());
    expect(drawn.scrolls).toEqual([at]);
    await typed.root.unmount();
  });

  it("opens whole only for a line its top half can't show", async () => {
    for (const [chosen, half] of [
      [null, true],
      ["l-0-0", true],
      ["l-3-5", false],
    ] as const) {
      const { root } = await open(chosen);
      expect([chosen, drawn.half]).toEqual([chosen, half]);
      await root.unmount();
    }
  });

  it("Hors plan is at the top already: nothing moves", async () => {
    const { root } = await open(null);
    expect(drawn.row).toBeNull();
    await live(() => drawn.list?.onLayout?.());
    expect(drawn.scrolls).toEqual([]);
    await root.unmount();
  });
});

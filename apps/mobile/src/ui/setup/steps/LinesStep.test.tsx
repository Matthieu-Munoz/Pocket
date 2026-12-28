// Setup's step 3 (onboarding design § Setup), on a real store: a usual line
// is a tap, an amount and a day; its bar comes after its sheet; the margin of
// a full month stays in sight. One set of starter groups per opening, so a
// press retried after a failure makes nothing twice.
import {
  type Cents,
  SETUP_FLOW_COPY as COPY,
  type Id,
  newId,
  STARTER_GROUPS,
} from "@pocket/shared";
import { type ReactNode, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device } from "@/test/native-host";
import { InSetup, type SetupWorld, settle, setupWorld } from "../test-world";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  world: null as unknown as {
    store: { state: unknown };
    api: Record<string, unknown>;
  },
  reduced: false,
  buttons: new Map<string, { onPress: () => void; disabled?: boolean }>(),
  pressed: new Map<string, () => void>(),
  sheet: null as { title: string; dirty: boolean } | null,
  /** The sheet leaves only when told to, as the native one takes its time. */
  hold: false,
  leave: null as (() => void) | null,
  entry: null as Record<string, unknown> | null,
  key: null as ((key: string) => void) | null,
  form: null as {
    form: Record<string, unknown>;
    update: (patch: object) => void;
  } | null,
  ask: null as Record<string, unknown> | null,
  levels: [] as { level: number; own?: boolean }[],
  texts: new Set<string>(),
  told: [] as string[],
  retry: null as (() => void) | null,
  focused: [] as string[],
  haptics: [] as string[],
  went: [] as unknown[],
  said: [] as { message: string; action?: { onPress: () => void } }[],
}));
const nothing = () => null;
/** A text's words, those of the texts in it too. */
const words = (node: unknown): string =>
  Array.isArray(node)
    ? node.map(words).join("")
    : typeof node === "object" && node !== null && "props" in node
      ? words((node.props as Props).children)
      : typeof node === "string" || typeof node === "number"
        ? String(node)
        : "";
function useOn<T>(map: Map<string, T>, label: string, value: T) {
  useEffect(() => {
    map.set(label, value);
    return () => {
      if (map.get(label) === value) map.delete(label);
    };
  });
}

vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return {
    ...reactNative,
    Text: (p: Props) => {
      const text = words(p.children);
      useEffect(() => {
        seen.texts.add(text);
        return () => void seen.texts.delete(text);
      });
      return reactNative.Text(p);
    },
  };
});
vi.mock("react-native-reanimated", async () => ({
  ...(await import("@/test/motion-host")).reanimated,
  withSequence: (...to: unknown[]) => to.at(-1),
}));
vi.mock("../../system/useReducedMotion", () => ({
  useReducedMotion: () => seen.reduced,
}));
vi.mock("expo-router", () => ({
  router: { setParams: (to: unknown) => void seen.went.push(to) },
}));
vi.mock("@/data/local-store", () => ({
  useLocalStore: () => seen.world.store,
}));
vi.mock("../../plan/pocket-store", () => ({
  localApi: new Proxy({}, { get: (_, name: string) => seen.world.api[name] }),
  useStoreView: (build: (state: unknown) => unknown) =>
    build(seen.world.store.state),
}));
vi.mock("../../plan/useOnline", () => ({
  writeErrorMessage: (error: Error) => error.message,
}));
vi.mock("../../objects/focus", () => ({
  focusOn: (view: () => { focus?: () => void } | null) =>
    setTimeout(() => view()?.focus?.()),
  // Once the sheet's window has gone.
  focusAfterSheet: (view: () => { focus?: () => void } | null) => {
    const timer = setTimeout(() => view()?.focus?.());
    return () => clearTimeout(timer);
  },
}));
vi.mock("../../objects/SlantedLevel", () => ({
  SlantedLevel: (p: { level: number; own?: boolean }) => {
    useEffect(() => void seen.levels.push({ level: p.level, own: p.own }));
    return null;
  },
}));
vi.mock("../../objects/AmountEntry", () => ({
  AmountEntry: (p: Props) => {
    useEffect(() => {
      seen.entry = p;
    });
    return null;
  },
}));
vi.mock("../../objects/SheetKeypad", async (real) => ({
  ...(await real<object>()),
  SheetKeypad: (p: { onKey: (key: string) => void }) => {
    useEffect(() => {
      seen.key = p.onKey;
    });
    return null;
  },
}));
vi.mock("../../plan/LineFields", () => ({
  LineFields: (p: never) => {
    useEffect(() => {
      seen.form = p;
      return () => {
        seen.form = null;
      };
    });
    return null;
  },
}));
vi.mock("../../system/BottomBar", () => ({
  BottomBar: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../../system/Screen", () => ({
  ScreenScrollView: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../../system/SharedAxis", () => ({ SharedAxis: nothing }));
vi.mock("../../system/ConfirmDialog", () => ({
  ConfirmDialog: (p: Props) => {
    useEffect(() => {
      seen.ask = p;
      return () => {
        seen.ask = null;
      };
    });
    return null;
  },
}));
vi.mock("../../system/FormSheet", () => ({
  FormSheet: (p: Props) => {
    useEffect(() => {
      seen.sheet = { title: p.title as string, dirty: p.dirty as boolean };
      return () => {
        seen.sheet = null;
      };
    });
    const close = () => {
      if (seen.hold) seen.leave = p.onClose as () => void;
      else (p.onClose as () => void)();
    };
    return (
      <>
        {p.children as ReactNode}
        {(p.keypad as ((n: number) => ReactNode) | undefined)?.(0)}
        {(p.action as (close: () => void) => ReactNode)(close)}
      </>
    );
  },
  SheetButton: (p: { label: string; onPress: () => void }) => {
    useOn(seen.buttons, p.label, p);
    return null;
  },
}));
vi.mock("../../system/Button", () => ({
  Button: (p: { label: string; onPress: () => void }) => {
    useOn(seen.buttons, p.label, p);
    return null;
  },
}));
vi.mock("../../system/IconButton", () => ({
  IconButton: (p: { label: string; onPress: () => void }) => {
    useOn(seen.buttons, p.label, p);
    return null;
  },
}));
vi.mock("../../system/FormError", () => ({
  FormError: (p: { message: string | null; onRetry?: () => void }) => {
    if (p.message) {
      seen.told.push(p.message);
      if (p.onRetry) seen.retry = p.onRetry;
    }
    return null;
  },
}));
vi.mock("../../system/haptics", () => ({
  haptic: (kind: string) => void seen.haptics.push(kind),
}));
vi.mock("../../system/snackbar", () => ({
  useSnackbar: () => ({ show: (p: never) => seen.said.push(p) }),
}));
vi.mock("../../system/Icon", () => ({ Icon: nothing }));
vi.mock("../../objects/Dashes", () => ({ Dashes: nothing }));
vi.mock("../../system/RingPressable", async () => {
  const { View } = await import("@/test/native-host");
  return {
    RingPressable: (p: Props) => {
      const label = p.accessibilityLabel as string;
      useOn(seen.pressed, label, p.onPress as () => void);
      useEffect(() => {
        const ref = p.ref as ((view: unknown) => void) | undefined;
        ref?.({ focus: () => seen.focused.push(label) });
        return () => ref?.(null);
      });
      return <View {...p} />;
    },
  };
});
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SetupProvider } = await import("../frame");
const { LinesStep } = await import("./LinesStep");

let world: SetupWorld;
let root: Awaited<ReturnType<typeof mount>> | null = null;
const open = async () => {
  root = await mount(
    <InSetup world={world} step="lines" Provider={SetupProvider}>
      <LinesStep />
    </InSetup>,
  );
};

beforeEach(async () => {
  world = await setupWorld();
  seen.world = world as never;
  for (const map of [seen.buttons, seen.pressed, seen.texts]) map.clear();
  seen.sheet = null;
  seen.hold = false;
  seen.leave = null;
  seen.retry = null;
  seen.ask = null;
  seen.reduced = false;
  for (const list of [
    seen.levels,
    seen.told,
    seen.focused,
    seen.haptics,
    seen.went,
    seen.said,
  ])
    list.length = 0;
});
afterEach(async () => {
  await root?.unmount();
  root = null;
  device.fontScale = 1;
});

const press = async (label: string) => {
  const on =
    seen.buttons.get(label)?.onPress ??
    seen.pressed.get(label) ??
    [...seen.pressed].find(([l]) => l.startsWith(`${label}, `))?.[1];
  if (!on)
    throw new Error(
      `no ${label}: ${[...seen.buttons.keys(), ...seen.pressed.keys()].join(" | ")}`,
    );
  await live(() => on());
  await settle();
};
const keys = async (digits: string) => {
  for (const key of digits) await live(() => seen.key?.(key));
};
const add = async (name: string, digits: string) => {
  await press(name);
  await keys(digits);
  await press(COPY.addToPlan);
};
const lines = () =>
  world.lines().map((l) => [l.name, l.amount, l.dueDay] as const);
const groupNames = () =>
  world
    .state()
    .all("group")
    .map((g) => g.name)
    .sort();
const TEN = STARTER_GROUPS.map((g) => g.name).sort();

describe("the usual lines", () => {
  it("are buttons, Autre ligne last, with a dash for the margin", async () => {
    await open();
    expect([...seen.pressed.keys()]).toEqual([
      "Salaire",
      "Loyer",
      "Courses",
      "Électricité",
      "Téléphone",
      "Transport",
      "Sorties",
      "Assurance",
      "Épargne",
      COPY.otherLine,
    ]);
    expect(seen.texts.has(COPY.marginNone)).toBe(true);
    expect(world.state().all("group")).toEqual([]);
  });

  it("an amount and a day, then the bar, the groups and the margin", async () => {
    await open();
    await press("Salaire");
    expect(seen.sheet).toEqual({ title: "Salaire", dirty: false });
    // The lock's 48 high.
    expect(seen.buttons.get(COPY.addToPlan)).toMatchObject({
      disabled: true,
      foot: true,
    });
    await keys("2100");
    expect(seen.sheet?.dirty).toBe(true);
    await press(COPY.dayEarlier);
    expect(seen.texts.has("reçu le 4")).toBe(true);
    await press(COPY.addToPlan);
    expect(lines()).toEqual([["Salaire", 210000, 4]]);
    expect(groupNames()).toEqual(TEN);
    expect(seen.sheet).toBeNull();
    expect(seen.haptics).toEqual(["confirm"]);
    expect(seen.pressed.has("Salaire")).toBe(false);
    expect(
      [...seen.pressed.keys()].some((l) => l.startsWith("Salaire, ")),
    ).toBe(true);
    expect(seen.texts.has(COPY.marginNone)).toBe(false);
    // The button has gone: TalkBack goes to the bar.
    expect(seen.focused.at(-1)).toMatch(/^Salaire, /);
  });

  it("the days go round the month; one spent through it has none", async () => {
    await open();
    await press("Loyer");
    for (let i = 0; i < 5; i++) await press(COPY.dayEarlier);
    expect(seen.texts.has("prélevé le 31")).toBe(true);
    await press(COPY.dayLater);
    expect(seen.texts.has("prélevé le 1er")).toBe(true);
    await live(() => seen.leave?.());
    await root?.unmount();
    await open();
    await press("Courses");
    expect(seen.texts.has(COPY.flowing)).toBe(true);
    expect(seen.buttons.has(COPY.dayLater)).toBe(false);
  });

  it("reopens on its bar: Enregistrer changes it, and only it", async () => {
    await open();
    await add("Loyer", "700");
    await press("Loyer");
    expect(seen.sheet).toEqual({ title: "Loyer", dirty: false });
    await press(COPY.dayLater);
    await keys("650");
    await press(COPY.save);
    expect(lines()).toEqual([["Loyer", 65000, 6]]);
    expect(world.state().all("group")).toHaveLength(10);
  });

  it("two presses in one frame make one line", async () => {
    await open();
    await press("Courses");
    await keys("320");
    const on = seen.buttons.get(COPY.addToPlan)?.onPress;
    await live(() => {
      on?.();
      on?.();
    });
    await settle();
    expect(lines()).toHaveLength(1);
  });

  it("Épargne says where its money goes, and gets there", async () => {
    await open();
    await press("Épargne");
    expect(seen.entry?.supportingText).toBe(COPY.savingsNewAccount);
    await keys("200");
    await press(COPY.addToPlan);
    const [pot] = world.state().all("pot");
    expect(world.lines()[0]?.potId).toBe(pot?.id);
    expect((await world.accounts()).map((a) => a.kind)).toEqual(["savings"]);
    await press("Épargne");
    expect(seen.entry?.supportingText).toBe(COPY.savingsPot("Épargne"));
  });

  it("a pasted amount refused saves nothing", async () => {
    await open();
    await press("Loyer");
    await keys("7");
    await live(() =>
      (seen.entry as { onRefused: (why: string) => void }).onRefused("non"),
    );
    expect(seen.buttons.get(COPY.addToPlan)?.disabled).toBe(true);
    await press(COPY.addToPlan);
    expect(lines()).toEqual([]);
  });
});

describe("a press retried after a failure", () => {
  for (const [at, stored] of [
    [1, false],
    [4, false],
    [4, true],
    [10, true],
    [11, false],
    [11, true],
  ] as const)
    it(`write ${at} ${stored ? "stored, its answer lost" : "lost"}: ten groups and one line`, async () => {
      await open();
      await press("Loyer");
      await keys("700");
      world.failAt(at, stored);
      await press(COPY.addToPlan);
      expect(seen.told.at(-1)).toBe("down");
      expect(seen.haptics).toEqual(["reject"]);
      expect(seen.sheet?.title).toBe("Loyer");
      world.heal();
      await press(COPY.addToPlan);
      expect(lines()).toEqual([["Loyer", 70000, 5]]);
      expect(groupNames()).toEqual(TEN);
    });

  it("given up halfway, another line finishes the same groups", async () => {
    await open();
    await press("Loyer");
    await keys("700");
    world.failAt(4);
    await press(COPY.addToPlan);
    world.heal();
    seen.leave = null;
    await press("Salaire");
    await keys("2100");
    await press(COPY.addToPlan);
    expect(groupNames()).toEqual(TEN);
  });

  it("nor does Autre ligne, nor Continuer, make the groups twice", async () => {
    await open();
    world.failAt(6, true);
    await press(COPY.otherLine);
    expect(seen.told.at(-1)).toBe("down");
    expect(seen.sheet).toBeNull();
    world.heal();
    await live(() => seen.retry?.());
    await settle();
    expect(groupNames()).toEqual(TEN);
    expect(seen.form?.form.groupId).toBe(
      world
        .state()
        .all("group")
        .find((g) => g.name === "Logement")?.id,
    );
    await press("Continuer");
    expect(groupNames()).toEqual(TEN);
    expect(seen.went).toEqual([{ step: "already" }]);
  });
});

it("Continuer alone makes the groups, and goes on", async () => {
  await open();
  await press("Continuer");
  expect(groupNames()).toEqual(TEN);
  expect(seen.went).toEqual([{ step: "already" }]);
});

it("a setup that has groups of its own keeps them", async () => {
  await world.run({
    type: "group.create",
    body: {
      id: newId(),
      name: "Maison",
      icon: "cottage",
      color: "ardoise",
      sortOrder: 0,
    },
  });
  await open();
  await press("Continuer");
  expect(groupNames()).toEqual(["Maison"]);
});

describe("another line", () => {
  it("Autre ligne opens Plan's editor, which chains lines", async () => {
    await open();
    await press(COPY.otherLine);
    expect(seen.sheet?.title).toBe("Nouvelle ligne");
    await live(() =>
      seen.form?.update({ name: "Internet", amount: 3000, dueDay: "8" }),
    );
    await press("Enregistrer et ajouter");
    expect(lines()).toEqual([["Internet", 3000, 8]]);
    expect(seen.form?.form.name).toBe("");
    await press("Enregistrer");
    expect(lines()).toHaveLength(1);
    expect(seen.haptics).toEqual(["confirm", "reject"]);
  });

  it("one that starts later or skips this month has its bar, and opens again", async () => {
    await open();
    await press(COPY.otherLine);
    await live(() =>
      seen.form?.update({
        name: "Eau",
        amount: 9000,
        dueDay: "8",
        frequency: "every3",
        firstMonth: "2027-01",
      }),
    );
    await press("Enregistrer");
    expect(seen.sheet).toBeNull();
    expect(lines()).toEqual([["Eau", 9000, 8]]);
    // There is a line: the margin is a figure, no dash.
    expect(seen.texts.has(COPY.marginNone)).toBe(false);
    await press("Eau");
    expect(seen.form?.form.name).toBe("Eau");
    await press("Supprimer");
    expect(lines()).toEqual([]);
    expect(seen.texts.has(COPY.marginNone)).toBe(true);
  });

  it("one the short sheet can't say whole reopens there", async () => {
    await open();
    await add("Assurance", "300");
    const [line] = world.lines();
    await live(() =>
      world.run({
        type: "line.patch",
        id: line?.id as Id,
        body: { frequency: "yearly", anchorMonth: "2027-03" as never },
      }),
    );
    await press("Assurance");
    expect(seen.form?.form.name).toBe("Assurance");
    expect(seen.buttons.has("Supprimer")).toBe(true);
  });
});

describe("Supprimer", () => {
  it("takes the line away at once; Annuler puts it back; its button is there again", async () => {
    await open();
    await add("Loyer", "700");
    await add("Courses", "320");
    await press("Loyer");
    await press("Supprimer");
    expect(lines()).toEqual([["Courses", 32000, null]]);
    expect(seen.said[0]?.message).toBe("Ligne supprimée");
    expect(seen.focused.at(-1)).toBe("Loyer");
    await live(() => seen.said[0]?.action?.onPress());
    await settle();
    // In its place: the first added comes first.
    expect([...seen.pressed.keys()].filter((l) => l.includes(", "))).toEqual([
      expect.stringMatching(/^Loyer/),
      expect.stringMatching(/^Courses/),
    ]);
  });

  it("asks first when the line has operations", async () => {
    const account = newId();
    await world.run({
      type: "account.create",
      body: {
        id: account,
        name: "Compte courant",
        kind: "current",
        startingBalance: 0 as Cents,
        startingDate: "2026-12-10" as never,
      },
    });
    await open();
    await add("Courses", "320");
    await live(() => world.spend(account, 1200, world.lines()[0]?.id as Id));
    await press("Courses");
    await press("Supprimer");
    expect(seen.ask).toMatchObject({ destructive: true });
    expect(lines()).toHaveLength(1);
    await live(() => (seen.ask as { onConfirm: () => void }).onConfirm());
    await settle();
    expect(lines()).toEqual([]);
    expect(seen.said).toEqual([{ message: "Ligne supprimée" }]);
  });
});

describe("the new bar (setup.plan.add-a-usual-line)", () => {
  it("waits empty behind its sheet, then draws to its length as it leaves", async () => {
    await open();
    seen.hold = true;
    await add("Loyer", "700");
    expect(seen.levels.length).toBeGreaterThan(0);
    expect(seen.levels.every((l) => l.level === 0)).toBe(true);
    expect(seen.focused).toEqual([]);
    await live(() => seen.leave?.());
    await settle();
    expect(seen.levels.at(-1)).toEqual({ level: 1, own: true });
    expect(seen.focused.at(-1)).toMatch(/^Loyer, /);
  });

  it("is at its final length at once under reduced motion", async () => {
    seen.reduced = true;
    await open();
    seen.hold = true;
    await add("Loyer", "700");
    expect(seen.levels.length).toBeGreaterThan(0);
    expect(seen.levels.every((l) => l.level === 1)).toBe(true);
  });
});

describe("the margin", () => {
  it("follows each line in place, with its words below zero", async () => {
    await open();
    await add("Salaire", "2100");
    expect([...seen.texts].some((t) => t.startsWith("2\u202f100"))).toBe(true);
    await add("Loyer", "2400");
    expect([...seen.texts].some((t) => /300.*de trop/.test(t))).toBe(true);
  });
});

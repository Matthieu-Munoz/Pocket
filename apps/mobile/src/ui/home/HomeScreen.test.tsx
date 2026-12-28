// Home on the phone (home redesign H2, H3): each state of home.md and what
// each part opens, on a real local store holding the example world.
import {
  ApiError,
  HOME_COPY,
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
  OBJECTS_COPY,
  setupSlip,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { type ReactNode, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { upsertBody } from "@/data/test-fixtures";
import { live, mount } from "@/test/live-render";
import { device, flatten } from "@/test/native-host";
import { drawn, motionOff, press } from "../objects/testing";
import type { MenuItem } from "../system/OverflowMenu";
import { emptyStore, type WorldStore, worldStore } from "./test-store";

type Props = Record<string, unknown>;
const at = vi.hoisted(() => ({
  world: null as WorldStore | null,
  phase: null as null | { phase: string },
  offline: null as null | { state: "offline" },
  today: "2026-12-10",
  now: "2026-12-10T10:00:00.000Z",
  kept: new Map<string, string>(),
  words: false,
  expired: false,
  went: [] as unknown[],
  said: [] as { message: string; action?: { onPress: () => void } }[],
  haptics: [] as string[],
  back: [] as (() => boolean)[],
  /** What _Autre montant_'s sheet was opened with. */
  amount: null as null | Record<string, unknown>,
  /** Accueil is the tab chosen, with nothing over it. */
  shown: { focused: true, chosen: true },
  /** Whether Home's content could arrive, at each draw. */
  arrivals: [] as (boolean | undefined)[],
  monthOnly: null as Record<string, unknown> | null,
  /** A held row's menu, and the sheet one of its items opened. */
  menu: [] as MenuItem[],
  request: null as unknown,
  /** Before setup: the month in the header, and its dates. */
  title: null as null | { title: string; subtitle: string | null },
  header: null as null | {
    month: string;
    onChange: (m: string) => void;
    sync: unknown;
  },
}));

vi.mock("react-native", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    ...reactNative,
    BackHandler: {
      addEventListener: (_: string, listener: () => boolean) => {
        at.back.push(listener);
        return {
          remove: () => {
            at.back = at.back.filter((l) => l !== listener);
          },
        };
      },
    },
  };
});
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("react-native-svg", () =>
  import("../objects/testing").then((m) => m.svg),
);
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  const go = (to: unknown) => at.went.push(to);
  return {
    router: { push: go, navigate: go },
    useIsFocused: () => true,
    useFocusEffect: (effect: () => () => void) => useEffect(effect, [effect]),
  };
});
vi.mock("expo-sqlite/kv-store", () => ({
  default: {
    getItemSync: (key: string) => at.kept.get(key) ?? null,
    setItemSync: (key: string, value: string) => at.kept.set(key, value),
  },
}));
vi.mock("@expo/ui/jetpack-compose", () => {
  const Pass = ({ children }: { children?: ReactNode }) => children ?? null;
  return { PullToRefreshBox: Pass, RNHostView: Pass };
});
vi.mock("@expo/ui/jetpack-compose/modifiers", () => ({
  fillMaxSize: () => null,
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => {
    if (!at.world) throw new Error("no store");
    const { controller } = at.world;
    const { phase, offline } = at;
    if (phase) return { ...controller, getPhase: () => phase };
    return offline
      ? { ...controller, getSyncStatus: () => offline }
      : controller;
  },
  setLocalSession: () => {},
}));
vi.mock("expo-network", () => ({ useNetworkState: () => ({}) }));
vi.mock("@/data/today", async (real) => ({
  ...(await real<typeof import("@/data/today")>()),
  deviceToday: () => at.today,
}));
vi.mock("@/keys", () => ({ useWordsToNote: () => at.words }));
vi.mock("../account/useSessionExpired", () => ({
  useSessionExpired: () => at.expired,
}));
vi.mock("../checkin/useCheckInBanner", async (real) => ({
  ...(await real<typeof import("../checkin/useCheckInBanner")>()),
  useMinuteClock: () => new Date(at.now),
}));
vi.mock("../bars/Headers", () => ({
  TitleHeader: (p: { title: string; subtitle: string | null }) => {
    at.title = { title: p.title, subtitle: p.subtitle };
    return null;
  },
  HomeHeader: ({ model }: { model: typeof at.header }) => {
    at.header = model;
    return null;
  },
}));
vi.mock("../bars/chrome", () => ({ useBackToNow: () => {} }));
vi.mock("../system/Screen", () => {
  const Pass = (p: { children?: ReactNode; header?: ReactNode }) => [
    p.header,
    p.children,
  ];
  return { Screen: Pass, ScreenScrollView: Pass };
});
vi.mock("../system/Arrive", async (real) => {
  const { Arrival, Arrive } = await real<typeof import("../system/Arrive")>();
  return {
    Arrive,
    Arrival: (p: Parameters<typeof Arrival>[0]) => {
      at.arrivals.push(p.ready);
      return <Arrival {...p} />;
    },
  };
});
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ ...at.shown }),
  useBackNow: () => () => false,
}));
vi.mock("../system/PocketHost", () => ({
  PocketHost: ({ children }: { children?: ReactNode }) => children,
}));
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => at.haptics.push(kind),
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => {
    const [api] = useState({
      show: (s: (typeof at.said)[number]) => at.said.push(s),
    });
    return api;
  },
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));
vi.mock("../system/Button", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    Button: ({ label, accessibilityLabel, ...props }: Props) => (
      <reactNative.Pressable
        {...props}
        accessibilityLabel={accessibilityLabel ?? label}
      />
    ),
  };
});
vi.mock("../system/InfoSheet", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    InfoSheet: (p: {
      title: string;
      onClose: () => void;
      children: (close: (then?: () => void) => void) => ReactNode;
    }) => (
      <reactNative.View testID="sheet" title={p.title} onClose={p.onClose}>
        {p.children((then) => (then ?? p.onClose)())}
      </reactNative.View>
    ),
  };
});
vi.mock("../system/FormSheet", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    FormSheet: (p: {
      title: string;
      onClose: () => void;
      action: (close: () => void) => ReactNode;
      children: ReactNode;
    }) => (
      <reactNative.View testID="sheet" title={p.title} onClose={p.onClose}>
        {p.children}
        {p.action(p.onClose)}
      </reactNative.View>
    ),
    SheetButton: ({ label, onPress }: Props) => (
      <reactNative.Pressable
        testID="sheet-button"
        accessibilityLabel={label}
        onPress={onPress}
      />
    ),
  };
});
const nothing = () => null;
vi.mock("../objects/AmountEntry", () => ({ AmountEntry: nothing }));
vi.mock("../system/DateField", () => ({ DateField: nothing }));
vi.mock("../system/SelectField", () => ({ SelectField: nothing }));
vi.mock("../system/RadioGroup", () => ({ RadioGroup: nothing }));
vi.mock("../system/SegmentedButtons", () => ({ SegmentedButtons: nothing }));
vi.mock("../add/PotAvatar", () => ({ PotAvatar: nothing }));
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("../system/FormError", () => ({ FormError: nothing }));
vi.mock("../plan/OverrideSheet", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    OverrideSheet: (p: Props) => {
      at.monthOnly = p;
      return <reactNative.View testID="sheet" title="month-only" />;
    },
  };
});
vi.mock("../close/AmountSheet", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    AmountSheet: (p: Props) => {
      at.amount = p;
      return <reactNative.View testID="sheet" title={p.title} />;
    },
  };
});
vi.mock("expo-clipboard", () => ({ setStringAsync: async () => {} }));
vi.mock("../system/OverflowMenu", () => ({
  OverflowMenu: (p: { open: boolean; groups: MenuItem[][] }) => {
    if (p.open) at.menu = p.groups.flat();
    return null;
  },
}));
vi.mock("../accounts/BalanceSheet", () => ({
  BalanceSheet: (p: { request: unknown }) => {
    at.request = p.request;
    return null;
  },
}));
vi.mock("../sync/RelaySyncSheet", () => ({ RelaySyncSheet: nothing }));
vi.mock("../pocket/EmptyState", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    EmptyState: (p: { icon: string; title: string; action: ReactNode }) => (
      <reactNative.View testID={p.icon} title={p.title}>
        {p.action}
      </reactNative.View>
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { HomeScreen } = await import("./HomeScreen");
const { beforeSetup } = await import("./purchase");
const { putOff } = await import("./use-slips");
const { forgetHeld, readDiscovery, seeTips } = await import(
  "../discover/device-record"
);
const { homeReady } = await import("./home-ready");
const { sharedMonth } = await import("../shared-month");
const { writes } = await import("./writes");
const { relayRangeView } = await import("../sync/relay-status");

const plain = (s: unknown) => String(s ?? "").replace(/[\u00a0\u202f]/g, " ");
const ALL_TIPS = "figure,colour,purchase";

/** What is on screen now: the whole tree drawn again. */
async function screen() {
  const root = await mount(<HomeScreen />);
  const look = async () => {
    drawn.length = 0;
    await root.rerender(<HomeScreen />);
    return drawn.filter(
      (d) => d.props.importantForAccessibility !== "no-hide-descendants",
    );
  };
  const labels = async () =>
    (await look())
      .map((d) => plain(d.props.accessibilityLabel))
      .filter(Boolean);
  return {
    labels,
    texts: async () =>
      (await look())
        .filter((d) => d.type === "Text")
        .map((d) => plain(text(d.props.children)))
        .filter(Boolean),
    headings: async () =>
      (await look())
        .filter((d) => d.props.accessibilityRole === "header")
        .map((d) => plain(d.props.accessibilityLabel ?? d.props.children)),
    /** The open sheet's title. */
    sheet: async () => {
      const found = (await look()).find((d) => d.props.testID === "sheet");
      return found ? plain(found.props.title) : null;
    },
    find: async (match: (p: Props) => boolean) =>
      (await look()).find((d) => match(d.props))?.props,
    press: async (label: string | RegExp) => {
      const found = (await look()).findLast((d) => {
        const said = plain(d.props.accessibilityLabel);
        return (
          d.props.onPress !== undefined &&
          (typeof label === "string" ? said === label : label.test(said))
        );
      });
      if (!found)
        throw new Error(`nothing to press: ${label}\n${await labels()}`);
      await live(() => press(found.props));
      // A slip leaves over a few frames.
      await live(() => new Promise((r) => setTimeout(r, 0)));
    },
    unmount: () => root.unmount(),
  };
}
function text(children: unknown): string {
  if (typeof children === "string" || typeof children === "number")
    return String(children);
  if (Array.isArray(children)) return children.map(text).join("");
  return "";
}
const store = () => {
  if (!at.world) throw new Error("no store");
  return at.world.store;
};
const rows = () =>
  store()
    .state.all("transaction")
    .filter((t) => t.deletedAt === null);
const spend = (amount: number, lineId: Id | null) =>
  store().run({
    type: "transaction.upsert",
    id: newId(),
    body: upsertBody({ amount, lineId, date: at.today as IsoDate }),
  });
const showMonth = (month: string) => live(() => at.header?.onChange(month));
/** Everything to confirm or to move, done. */
async function settleAll() {
  await store().run({
    type: "due.validate",
    body: {
      lineId: X.lines.electricite,
      month: "2026-12" as MonthKey,
      amount: 6800,
      accountId: X.accounts.compteCourant,
      date: at.today as IsoDate,
      transactionId: newId(),
    },
  });
  for (const t of store().state.all("pendingTransfer"))
    if (t.doneAt === null && t.deletedAt === null)
      await store().run({
        type: "transfer.done",
        id: t.id,
        body: { date: at.today as IsoDate },
      });
}

beforeEach(async () => {
  at.today = "2026-12-10";
  at.now = "2026-12-10T10:00:00.000Z";
  at.world = await worldStore(at.today as IsoDate);
  at.phase = null;
  at.offline = null;
  at.kept.clear();
  at.kept.set("pocket.tips.seen", ALL_TIPS);
  forgetHeld();
  at.words = false;
  at.expired = false;
  at.went.length = 0;
  at.said.length = 0;
  at.haptics.length = 0;
  at.back.length = 0;
  at.amount = null;
  at.menu = [];
  at.request = null;
  at.monthOnly = null;
  sharedMonth.set(null);
  for (const id of putOff.get()) putOff.remove(id);
  motionOff.current = true;
  device.fontScale = 1;
  device.width = 390;
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
});

describe("Home's states (home.md § States)", () => {
  it("an ordinary day: headings and reading order", async () => {
    const home = await screen();
    expect(await home.headings()).toEqual([
      "À faire, 2",
      "Reste à dépenser",
      // The pocket's second page: hidden from TalkBack while it is off.
      "Comptes",
      "Dépenses au fil du mois",
      "À venir",
      "Comptes",
    ]);
    const said = await home.labels();
    const order = [
      /^Électricité, 68 € aujourd’hui$/,
      /^Reprendre 180 €$/,
      /^Reste à dépenser,? 507 euros 85/,
      /^19 euros 53 par jour/,
      /^Reste à dépenser, page 1 sur 2$/,
      /^Courses, /,
      /^Hors plan/,
      /^Voir les mois à venir$/,
      /^Compte courant, /,
      /^Voyage, /,
    ].map((label) => said.findLastIndex((s) => label.test(s)));
    expect(order).not.toContain(-1);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    await home.unmount();
  });

  it("nothing waiting: no slip, no sentence about it", async () => {
    await settleAll();
    const home = await screen();
    expect((await home.headings())[0]).toBe("Reste à dépenser");
    await home.unmount();
  });

  it("four things or more: the last slip counts them and opens _À faire_", async () => {
    at.words = true;
    at.expired = true;
    const home = await screen();
    expect(await home.labels()).toContain("À faire, 4");
    await home.press("et 2 autres");
    expect(await home.sheet()).toBe("À faire");
    const said = await home.labels();
    const buttons = [
      "Les noter, Note tes 12 mots",
      "Se reconnecter, Reconnecte-toi",
      "Valider Électricité",
      "C’est fait, 180 euros repris de la poche Voyage",
    ].map((b) => said.lastIndexOf(b));
    expect(buttons).not.toContain(-1);
    expect([...buttons].sort((a, b) => a - b)).toEqual(buttons);
    await home.unmount();
  });

  it("a short month: _Il manque_, no pace, and the slip to cover it", async () => {
    await spend(56000, null);
    const home = await screen();
    expect(await home.headings()).toContain("Il manque");
    const texts = await home.texts();
    expect(texts).toContain("pour tenir ton plan jusqu’au 4 janvier");
    expect(texts).toContain("Le mois est trop juste");
    expect(texts).not.toContain("par jour");
    await home.press("Choisir, Le mois est trop juste");
    expect(await home.sheet()).toBe("Trouver 52,15 €");
    await home.unmount();
  });

  it("zero: the sentence, no pace", async () => {
    await spend(50785, null);
    const home = await screen();
    const texts = await home.texts();
    expect(texts).toContain("Ton plan utilise tout le budget.");
    expect(texts).not.toContain("par jour");
    await home.unmount();
  });

  it("first use: the tips one at a time, remembered on this phone", async () => {
    at.kept.clear();
    forgetHeld();
    await settleAll();
    const home = await screen();
    expect(await home.texts()).toContain("Voici ton reste");
    await home.press("Compris, Voici ton reste");
    expect(await home.texts()).toContain("La couleur, c’est ce qu’il reste");
    expect(at.kept.get("pocket.tips.seen")).toBe("figure");
    await home.press(/^Compris, La couleur/);
    await home.press(/^Compris, Envie d’un achat/);
    expect((await home.headings())[0]).toBe("Reste à dépenser");
    await home.unmount();
  });

  it("before setup: one slip on a dry pocket, the month alone, and Add is told to go", async () => {
    at.world = await emptyStore(at.today as IsoDate);
    const home = await screen();
    const slip = setupSlip(false);
    const said = await home.labels();
    expect(said).toContain("À faire, 1");
    expect(said).toContain(`${slip.title}, ${slip.detail}`);
    // No month has begun: its name, without dates.
    expect(at.title).toEqual({ title: "Décembre", subtitle: null });
    expect(await home.headings()).toContain(HOME_COPY.heroLabel);
    expect(beforeSetup.get()).toBe(true);
    await home.press(slip.spoken);
    expect(at.went).toEqual(["/setup/start-day"]);
    // It stays: only setup takes it away.
    expect(await home.labels()).toContain(slip.spoken);
    await home.unmount();
    expect(beforeSetup.get()).toBe(false);
  });

  it("setup left halfway: Reprendre, at its step, under the budget month's dates", async () => {
    at.world = await emptyStore(at.today as IsoDate);
    await store().run({
      type: "settings.startDay",
      body: { startDay: 5 },
    });
    await store().run({ type: "setup.patch", body: { step: "lines" } });
    const home = await screen();
    expect(at.title?.subtitle).toMatch(/5 déc/);
    await home.press(setupSlip(true).spoken);
    expect(at.went).toEqual(["/setup/lines"]);
    await home.unmount();
  });

  it("no spending line: the sentence and _Ajouter une ligne_", async () => {
    for (const line of store().state.all("line"))
      if (line.kind === "spending")
        await store().run({ type: "line.archive", id: line.id });
    const home = await screen();
    // This month keeps the lines it used; the next one has none.
    await showMonth("2027-01");
    expect(await home.texts()).toContain(OBJECTS_COPY.noLines);
    await home.press(OBJECTS_COPY.addLine);
    expect(at.went).toEqual([
      { pathname: "/plan/line/[id]", params: { id: "new" } },
    ]);
    await home.unmount();
  });

  it("the last day: no pace", async () => {
    at.today = "2027-01-04";
    at.now = "2027-01-04T10:00:00.000Z";
    at.world?.setToday(at.today as IsoDate);
    const home = await screen();
    expect(await home.texts()).not.toContain("par jour");
    await home.unmount();
  });

  it("a month to come: pencil, text only, no slip, no À venir, no Comptes", async () => {
    const home = await screen();
    await showMonth("2027-01");
    expect(await home.headings()).toEqual([
      "Reste prévu",
      "Dépenses au fil du mois",
    ]);
    expect(
      await home.find((p) => /Reste prévu/.test(plain(p.accessibilityLabel))),
    ).not.toHaveProperty("onPress");
    await home.unmount();
  });

  it("a past month: one slip while open; closed, the figure opens its summary", async () => {
    const home = await screen();
    await showMonth("2026-11");
    expect(await home.headings()).toEqual([
      "Il restait",
      "Dépenses au fil du mois",
    ]);
    await home.press(/^Il restait/);
    expect(at.went).toEqual([
      { pathname: "/close/[month]", params: { month: "2026-11" } },
    ]);
    await home.unmount();

    at.today = "2027-01-12";
    at.now = "2027-01-12T10:00:00.000Z";
    at.world?.setToday(at.today as IsoDate);
    const later = await screen();
    await showMonth("2026-12");
    expect(await later.labels()).toContain("À faire, 1");
    await later.press("Clôturer décembre");
    expect(at.went.at(-1)).toEqual({
      pathname: "/close/[month]",
      params: { month: "2026-12" },
    });
    // It only opened the close: the slip is still there.
    expect(await later.labels()).toContain("À faire, 1");
    await later.unmount();
  });

  it("loading: the pocket with blocks and five tracks; failed: try again", async () => {
    at.phase = { phase: "opening" };
    at.world = await emptyStore(at.today as IsoDate);
    const controller = at.world.controller;
    at.world = {
      ...at.world,
      controller: { ...controller, getStateVersion: () => -1 },
    };
    const home = await mount(<HomeScreen />);
    expect(drawn.some((d) => d.props.testID === "home-loading")).toBe(true);
    await home.unmount();
    at.phase = { phase: "failed" };
    const failed = await screen();
    // The store is on the phone: never the server's sentence (RA-02).
    expect((await failed.find((p) => p.testID === "error"))?.title).toBe(
      "Cette page n’a pas pu s’afficher. Réessaie.",
    );
    expect(await failed.labels()).toContain("Réessayer");
    await failed.unmount();
  });

  it("offline: no slip for it, the header says it", async () => {
    await settleAll();
    const status = at.world?.controller.getSyncStatus();
    at.offline = { ...status, state: "offline", outbox: 0 } as never;
    const home = await screen();
    expect((await home.headings())[0]).toBe("Reste à dépenser");
    // The range line's words are `relayRangeView`'s, given the data.
    expect(at.header?.sync).toBeTruthy();
    expect(relayRangeView(at.offline as never)).toMatchObject({
      icon: "cloud_off",
      text: "hors ligne",
    });
    await home.unmount();
  });

  it("large text keeps every part", async () => {
    device.fontScale = 2;
    const home = await screen();
    expect(await home.headings()).toHaveLength(6);
    await home.unmount();
  });
});

describe("what each part opens (home.md § Interactions)", () => {
  it("the figure, the pace, an account", async () => {
    const home = await screen();
    await home.press(/Voir le calcul/);
    expect(await home.sheet()).toBe("D’où vient ton reste");
    await home.unmount();

    const pace = await screen();
    await pace.press(/Voir ton rythme/);
    expect(await pace.sheet()).toBe("Ton rythme");
    await pace.unmount();

    const account = await screen();
    await account.press(/^Titres-resto|^Carte titres|^Espèces/);
    expect(await account.sheet()).not.toBeNull();
    await account.press("Voir les opérations");
    expect(at.went).toHaveLength(1);
    expect(await account.sheet()).toBeNull();
    await account.unmount();
  });

  it("_Valider_ asks for the amount, logs once, and can be undone", async () => {
    const before = rows().length;
    const home = await screen();
    await home.press("Valider Électricité");
    expect(await home.sheet()).toBe("Montant de la facture");
    // The slip waits for the save, with no progress of its own.
    expect(await home.labels()).toContain("À faire, 2");
    expect(
      (await home.find((p) => p.accessibilityLabel === "Valider Électricité"))
        ?.loading,
    ).toBe(false);
    const save = await home.find((p) => p.testID === "sheet-button");
    await live(() => {
      press(save ?? {});
      press(save ?? {});
    });
    await live(() => store().settled());
    expect(rows()).toHaveLength(before + 1);
    expect(await home.sheet()).toBeNull();
    expect(await home.labels()).toContain("À faire, 1");
    expect(plain(at.said[0]?.message)).toBe("Électricité validée : 68,00 €");
    expect(at.haptics).toEqual(["confirm"]);

    await live(() => at.said[0]?.action?.onPress());
    await live(() => store().settled());
    expect(rows()).toHaveLength(before);
    expect(await home.labels()).toContain("Électricité, 68 € aujourd’hui");
    await home.unmount();
  });

  it("its sheet closed without saving, the slip stays", async () => {
    const home = await screen();
    await home.press("Valider Électricité");
    const sheet = await home.find((p) => p.testID === "sheet");
    await live(sheet?.onClose as () => void);
    expect(await home.sheet()).toBeNull();
    expect(await home.labels()).toContain("Électricité, 68 € aujourd’hui");
    await home.unmount();
  });

  it("_Pas ce mois-ci_, in a slip's detail, skips it, with _Annuler_", async () => {
    const home = await screen();
    await home.press("Électricité, 68 € aujourd’hui");
    expect(await home.sheet()).toBe("Électricité");
    await home.press("Pas ce mois-ci");
    await live(() => store().settled());
    expect(await home.labels()).toContain("À faire, 1");
    expect(at.said).toHaveLength(1);
    await home.unmount();
  });

  it("_C’est fait_ moves the money in place, once", async () => {
    const home = await screen();
    await home.press("Reprendre 180 €");
    const done = await home.find(
      (p) =>
        plain(p.accessibilityLabel) ===
        "C’est fait, 180 euros repris de la poche Voyage",
    );
    await live(() => {
      press(done ?? {});
      press(done ?? {});
    });
    await live(() => store().settled());
    expect(at.said.map((s) => plain(s.message))).toEqual([
      "180 € sur ton compte courant",
    ]);
    expect(await home.labels()).toContain("À faire, 1");
    await home.unmount();
  });

  it("a transfer into a pot says which", async () => {
    // Its transfer taken back, November's leftover waits again.
    await store().run({
      type: "transaction.delete",
      id: X.transactions.virementResteNovembre,
    });
    const home = await screen();
    await home.press("Mettre 126,40 €");
    await home.press(/^C’est fait, 126 euros 40/);
    await live(() => store().settled());
    expect(at.said.map((s) => plain(s.message))).toEqual([
      "126,40 € dans la poche Voyage",
    ]);
    await home.unmount();
  });

  it("_Plus tard_ hides the week's review until the next launch", async () => {
    at.today = "2026-12-13";
    at.now = "2026-12-13T19:00:00.000Z";
    at.world?.setToday(at.today as IsoDate);
    const home = await screen();
    expect(await home.texts()).toContain("Point de la semaine");
    await home.press("Point de la semaine");
    await home.press(/^Point de la semaine, /);
    await home.press("Plus tard");
    expect(await home.texts()).not.toContain("Point de la semaine");
    await home.unmount();
  });

  it("an overspent bar: _Rattraper_, _Ajouter_, _Opérations_", async () => {
    const home = await screen();
    await home.press(/^Sorties, /);
    await home.press("Rattraper, Sorties");
    expect(await home.sheet()).toBe("Rattraper 20 €");
    await home.press("Prendre 20 euros sur Cadeaux, 105 euros disponibles");
    await live(() => store().settled());
    expect(plain(at.said[0]?.message)).toBe(
      "20 € pris sur Cadeaux pour Sorties",
    );
    expect(await home.sheet()).toBeNull();
    expect(at.haptics).toEqual(["confirm"]);
    // Caught up: what is left goes up by the 20 €.
    expect((await home.labels()).some((s) => s.includes("527 euros 85"))).toBe(
      true,
    );
    await home.press("Ajouter, Sorties");
    await home.press("Opérations, Sorties");
    expect(at.went).toEqual([
      { pathname: "/add", params: { line: X.lines.sorties } },
      {
        pathname: "/line/[id]",
        params: { id: X.lines.sorties, month: "2026-12" },
      },
    ]);
    await home.unmount();
  });

  it("a ticket opens its payment; _Modifier_ its line; then the months ahead and a pot", async () => {
    const home = await screen();
    const ticket = (await home.labels()).find((s) => /automatique/.test(s));
    await home.press(ticket ?? "no ticket");
    expect(await home.sheet()).not.toBeNull();
    await home.press("Modifier");
    expect(await home.sheet()).toBeNull();
    await home.press("Voir les mois à venir");
    await home.press(/^Voyage, /);
    expect(at.went).toEqual([
      expect.objectContaining({ pathname: "/plan/line/[id]" }),
      { pathname: "/plan", params: { view: "ahead" } },
      { pathname: "/pots/[id]", params: { id: X.pots.voyage } },
    ]);
    await home.unmount();
  });
});

describe("a purchase with no date (_Sans date fixe_)", () => {
  const DEC = "2026-12" as MonthKey;
  async function barber(today: string, over = {}) {
    at.world = await worldStore(today as IsoDate);
    at.today = today;
    at.now = `${today}T10:00:00.000Z`;
    const made = await store().run<"line.create">({
      type: "line.create",
      body: {
        groupId: X.groups.courses,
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
    if ("error" in made) throw new Error(made.message);
    return made.result.id;
  }
  const planned = (id: Id) =>
    store()
      .state.all("lineOverride")
      .find((o) => o.lineId === id && o.month === DEC)?.amount;

  it("its bar notes it or moves it to January, with _Annuler_", async () => {
    const id = await barber("2026-12-10");
    const home = await screen();
    await home.press(/^Barbier, pas encore fait/);
    await home.press("Noter l’achat, Barbier");
    expect(at.went).toEqual([{ pathname: "/add", params: { line: id } }]);
    await home.press("Déplacer en janvier, Barbier");
    await live(() => store().settled());
    expect(at.said.map((s) => s.message)).toEqual(["Déplacé en janvier"]);
    expect(store().state.get("line", id)?.startMonth).toBe("2027-01");
    await live(() => at.said[0]?.action?.onPress());
    await live(() => store().settled());
    expect(store().state.get("line", id)?.startMonth).toBe(DEC);
    await home.unmount();
  });

  it("every month, its bar takes it out of this one", async () => {
    const id = await barber("2026-12-10", {
      frequency: "monthly",
      anchorMonth: null,
    });
    const home = await screen();
    await home.press(/^Barbier, pas encore fait/);
    await home.press("Pas ce mois-ci, Barbier");
    await live(() => store().settled());
    expect(at.said.map((s) => s.message)).toEqual(["Retiré de ce mois-ci"]);
    expect(planned(id)).toBe(0);
    await live(() => at.said[0]?.action?.onPress());
    await live(() => store().settled());
    expect(planned(id)).toBeUndefined();
    await home.unmount();
  });

  it("the month about to end, a slip asks: noted, moved, left out or later", async () => {
    const id = await barber("2027-01-03");
    await settleAll();
    const provision = store()
      .state.all("line")
      .find((l) => l.name === "Provision assurance auto");
    await store().run({
      type: "due.skip",
      body: { lineId: provision?.id as Id, month: DEC },
    });
    const home = await screen();
    await home.press("Noter l’achat, Barbier");
    expect(at.went).toEqual([{ pathname: "/add", params: { line: id } }]);
    const detail = () => home.press("Barbier, 25 € prévus en décembre");
    await detail();
    await home.press("Pas ce mois-ci");
    await live(() => store().settled());
    expect(at.said.at(-1)?.message).toBe("Retiré de ce mois-ci");
    expect(planned(id)).toBe(0);
    await live(() => at.said.at(-1)?.action?.onPress());
    await live(() => store().settled());
    await detail();
    await home.press("Déplacer en janvier");
    await live(() => store().settled());
    expect(at.said.at(-1)?.message).toBe("Déplacé en janvier");
    expect(store().state.get("line", id)?.startMonth).toBe("2027-01");
    await home.unmount();
  });
});

describe("actions a person tries (actions round)", () => {
  /** Two more things waiting: _À faire_ is reached by _et 2 autres_. */
  const many = async () => {
    at.words = true;
    at.expired = true;
    const home = await screen();
    await home.press("et 2 autres");
    return home;
  };
  const undo = async () => {
    await live(() => at.said.at(-1)?.action?.onPress());
    await live(() => store().settled());
  };
  const pending = (id: Id) =>
    store()
      .state.all("pendingTransfer")
      .find((t) => t.id === id);
  const repay = () => {
    const t = store()
      .state.all("pendingTransfer")
      .find((x) => x.doneAt === null && x.deletedAt === null);
    if (!t) throw new Error("no transfer to make");
    return t;
  };

  it("_Modifier_ opens the line on its payment's month, whatever Plan shows", async () => {
    sharedMonth.set("2027-01" as MonthKey);
    const home = await screen();
    await home.press("Électricité, 68 € aujourd’hui");
    await home.press("Modifier");
    expect(at.went).toEqual([
      { pathname: "/plan/line/[id]", params: { id: X.lines.electricite } },
    ]);
    expect(sharedMonth.get()).toBe("2026-12");
    sharedMonth.set("2027-01" as MonthKey);
    const ticket = (await home.labels()).find((s) => /automatique/.test(s));
    await home.press(ticket ?? "no ticket");
    await home.press("Modifier");
    expect(sharedMonth.get()).toBe("2026-12");
    await home.unmount();
  });

  it("_C’est fait_ in _À faire_ closes the list: _Annuler_ is in reach", async () => {
    const home = await many();
    const id = repay().id;
    await home.press("C’est fait, 180 euros repris de la poche Voyage");
    await live(() => store().settled());
    expect(await home.sheet()).toBeNull();
    expect(at.said).toHaveLength(1);
    expect(pending(id)?.doneAt).not.toBeNull();
    await undo();
    expect(pending(id)?.doneAt).toBeNull();
    await home.unmount();
  });

  it("refused in _À faire_, it stays there with its error", async () => {
    const home = await many();
    vi.spyOn(writes, "markTransferDone").mockRejectedValueOnce(
      new ApiError(409, "conflict", "Déjà fait"),
    );
    await home.press("C’est fait, 180 euros repris de la poche Voyage");
    expect(await home.sheet()).toBe("À faire");
    expect(await home.texts()).toContain("Déjà fait");
    await home.unmount();
  });

  it("a thing's name in _À faire_ opens its detail; the button still acts", async () => {
    const home = await many();
    await home.press("Électricité, 68 € aujourd’hui");
    expect(await home.sheet()).toBe("Électricité");
    await home.press("Pas ce mois-ci");
    await live(() => store().settled());
    expect(at.said).toHaveLength(1);
    await home.unmount();
  });

  it("another sum was moved: _Autre montant_, then _C’est fait_ with it", async () => {
    const home = await screen();
    const id = repay().id;
    await home.press("Reprendre 180 €");
    await home.press(/^Reprendre 180 €, /);
    // What it is for, and where it goes.
    expect(await home.texts()).toEqual(
      expect.arrayContaining([
        "De la poche Voyage",
        expect.stringMatching(/^Pour .*payé avec la poche/),
      ]),
    );
    await home.press("Autre montant");
    expect(await home.sheet()).toBe("Autre montant");
    expect(at.amount).toMatchObject({ start: 18000, button: "Enregistrer" });
    await live(() =>
      (at.amount as { onDone: (c: number) => unknown }).onDone(15000),
    );
    await live(() => store().settled());
    await live((at.amount as { onClose: () => void }).onClose);
    expect(pending(id)).toMatchObject({ amount: 15000, doneAt: null });
    // One field, corrected: silent (patterns § Undo).
    expect(at.said).toEqual([]);
    await home.press("C’est fait, 150 euros repris de la poche Voyage");
    await live(() => store().settled());
    expect(plain(at.said.at(-1)?.message)).toBe("150 € sur ton compte courant");
    expect(pending(id)?.doneAt).not.toBeNull();
    await home.unmount();
  });

  it("_Plus tard_ can be taken back", async () => {
    at.today = "2026-12-13";
    at.now = "2026-12-13T19:00:00.000Z";
    at.world?.setToday(at.today as IsoDate);
    const home = await screen();
    await home.press("Point de la semaine");
    await home.press(/^Point de la semaine, /);
    await home.press("Plus tard");
    expect(await home.texts()).not.toContain("Point de la semaine");
    expect(at.said.at(-1)).toMatchObject({
      message: "Plus tard",
      action: { label: "Annuler" },
    });
    await undo();
    expect(await home.texts()).toContain("Point de la semaine");
    await home.unmount();
  });

  it("Back on another month returns to this one; then it leaves", async () => {
    const back = () => [...at.back].reverse().some((listener) => listener());
    const home = await screen();
    expect(back()).toBe(false);
    await showMonth("2027-01");
    expect(await home.headings()).toContain("Reste prévu");
    let taken = false;
    await live(() => {
      taken = back();
    });
    expect(taken).toBe(true);
    expect(await home.headings()).toContain("Reste à dépenser");
    expect(back()).toBe(false);
    await home.unmount();
  });

  it("_Modifié après clôture_ opens what changed; the figure still its summary", async () => {
    const home = await screen();
    await showMonth("2026-11");
    await home.press(/^Modifié après clôture/);
    expect(at.went).toEqual([
      { pathname: "/after-close/[month]", params: { month: "2026-11" } },
    ]);
    const said = (await home.texts()).filter((t) => /^Modifié après/.test(t));
    expect(said).toEqual(["Modifié après clôture : −12 €"]);
    // Read once: on its own button, not at the figure's end too.
    const read = (await home.labels()).filter((l) =>
      /Modifié après clôture/.test(l),
    );
    expect(read).toHaveLength(1);
    await home.unmount();
  });

  it("a line in _D’où vient ton reste_ opens its month", async () => {
    const home = await screen();
    await home.press(/Voir le calcul/);
    await home.press("Dépassements, moins 20 euros.");
    await home.press("Sorties, moins 20 euros.");
    expect(at.went).toEqual([
      {
        pathname: "/line/[id]",
        params: { id: X.lines.sorties, month: "2026-12" },
      },
    ]);
    await home.unmount();
  });

  it("an unplanned expense in _D’où vient ton reste_ opens its operation (TD-22)", async () => {
    const home = await screen();
    await home.press(/Voir le calcul/);
    await home.press(/^Hors plan, moins/);
    await home.press(/^Quincaillerie, moins/);
    expect(at.went).toEqual([
      expect.objectContaining({
        params: expect.objectContaining({
          id: rows().find((t) => t.amount === 2110)?.id,
        }),
      }),
    ]);
    await home.unmount();
  });

  it("_Hors plan_: an expense opens its operation, _Opérations_ the month's (TD-26, TD-27)", async () => {
    const home = await screen();
    await home.press(/^Hors plan, /);
    await home.press(/^Quincaillerie, /);
    expect(at.went).toEqual([
      expect.objectContaining({
        params: expect.objectContaining({
          id: rows().find((t) => t.amount === 2110)?.id,
        }),
      }),
    ]);
    at.went.length = 0;
    await home.press("Opérations, Hors plan");
    expect(at.went).toEqual([
      {
        pathname: "/line/[id]",
        params: { id: "unplanned", month: "2026-12" },
      },
    ]);
    await home.unmount();
  });

  it("an account held in the pocket has its menu from Comptes (AC-18)", async () => {
    const home = await screen();
    const cash = /^Espèces, 40 euros aujourd’hui/;
    const hold = async () => {
      const row = await home.find((p) =>
        cash.test(plain(p.accessibilityLabel)),
      );
      at.menu = [];
      await live(() => (row?.onLongPress as (() => void) | undefined)?.());
      expect(await home.sheet()).toBeNull();
    };
    const pick = (label: string) =>
      live(() => at.menu.find((i) => i.label === label)?.onPress());
    await hold();
    expect(at.menu.map((i) => i.label)).toContain("Virement");
    await pick("Corriger le solde");
    expect(at.request).toEqual({ kind: "correct", id: X.accounts.especes });
    // Saved from here too, with _Annuler_.
    await hold();
    const shown = () =>
      store().state.get("account", X.accounts.especes)?.starred;
    const before = shown();
    await pick("Visible à l’accueil");
    await live(() => store().settled());
    expect(shown()).toBe(!before);
    await undo();
    expect(shown()).toBe(before);
    await home.unmount();
  });

  it("a payment in an account's sheet opens its own (TD-39)", async () => {
    const home = await screen();
    await home.press(/^Compte courant, /);
    expect(await home.sheet()).toBe("Compte courant");
    // To confirm today: it waits in a slip.
    await home.press("Électricité, moins 68 euros prévus");
    expect(await home.sheet()).toBe("Électricité");
    await home.press("Pas ce mois-ci");
    await live(() => store().settled());
    expect(at.said).toHaveLength(1);
    // Still to come: its ticket.
    await home.press(/^Compte courant, /);
    await home.press("Netflix, moins 13 euros 49 prévus");
    expect(await home.sheet()).toBe("Netflix");
    expect(at.went).toEqual([]);
    await home.unmount();
  });

  it("an automatic payment's amount changes for its month alone, with _Annuler_ (WB-66)", async () => {
    const home = await screen();
    await home.press(/^Compte courant, /);
    await home.press("Netflix, moins 13 euros 49 prévus");
    await home.press("Changer pour ce mois seulement");
    expect(await home.sheet()).toBe("month-only");
    const { line, month, fixed, onSave, onClose } = at.monthOnly as {
      line: { id: Id };
      month: MonthKey;
      fixed: boolean;
      onSave: (month: MonthKey, amount: number) => Promise<void>;
      onClose: () => void;
    };
    expect([line.id, month, fixed]).toEqual([X.lines.netflix, "2026-12", true]);
    // Nothing is skipped by the press alone.
    expect(at.said).toEqual([]);
    const own = () =>
      store()
        .state.all("lineOverride")
        .find((o) => o.lineId === line.id && o.month === month)?.amount;
    const before = own();
    await live(() => onSave(month, 1599));
    expect(readDiscovery().tried).toEqual(["month"]);
    await live(onClose);
    expect(await home.sheet()).toBeNull();
    expect(own()).toBe(1599);
    expect(at.said.map((s) => s.message)).toEqual(["Modification enregistrée"]);
    await undo();
    expect(own()).toBe(before);
    await home.unmount();
  });

  it("a past month not closed yet: _Opérations_ on its bars", async () => {
    at.today = "2027-01-12";
    at.now = "2027-01-12T10:00:00.000Z";
    at.world?.setToday(at.today as IsoDate);
    const home = await screen();
    await showMonth("2026-12");
    await home.press(/^Courses, /);
    expect(await home.labels()).not.toContain("Ajouter, Courses");
    await home.press("Opérations, Courses");
    expect(at.went).toEqual([
      {
        pathname: "/line/[id]",
        params: { id: X.lines.courses, month: "2026-12" },
      },
    ]);
    await home.unmount();
  });
});

describe("how Home moves", () => {
  /**
   * The first look of what is drawn: its rows start faded out. A state layer
   * at rest is faded out too, but takes no touch.
   */
  const arrives = () =>
    drawn.some(
      (d) =>
        d.type === "Animated.View" &&
        d.props.pointerEvents !== "none" &&
        flatten(d.props.style).opacity === 0,
    );
  beforeEach(() => {
    at.shown = { focused: true, chosen: true };
    homeReady.set(false);
  });

  it("at launch it is at its place under the splash, and arrives once its tab is chosen again", async () => {
    drawn.length = 0;
    at.arrivals.length = 0;
    const root = await mount(<HomeScreen />);
    expect(homeReady.get()).toBe(true);
    expect(arrives()).toBe(false);
    expect(at.arrivals).not.toContain(true);
    at.shown = { focused: false, chosen: false };
    await root.rerender(<HomeScreen />);
    expect(at.arrivals.at(-1)).toBe(true);
    await root.unmount();
  });

  it("opened after the launch, it arrives", async () => {
    homeReady.set(true);
    drawn.length = 0;
    const root = await mount(<HomeScreen />);
    expect(arrives()).toBe(true);
    await root.unmount();
  });

  it("another month takes the place of this one, without an arrival", async () => {
    homeReady.set(true);
    const home = await screen();
    drawn.length = 0;
    await showMonth("2027-01");
    const leaving = drawn.find((d) => d.props.exiting !== undefined);
    expect(leaving?.props.pointerEvents).toBe("none");
    expect(leaving?.props.importantForAccessibility).toBe(
      "no-hide-descendants",
    );
    expect(await home.headings()).toContain("Reste prévu");
    await home.unmount();
  });

  it("a refused _Pas ce mois-ci_ is felt, and nothing goes", async () => {
    const home = await screen();
    await home.press("Électricité, 68 € aujourd’hui");
    // Validated from elsewhere while its sheet was open.
    const skip = await home.find(
      (p) => plain(p.accessibilityLabel) === "Pas ce mois-ci",
    );
    vi.spyOn(writes, "skipDue").mockRejectedValueOnce(
      new ApiError(409, "conflict", "Déjà fait"),
    );
    vi.spyOn(console, "log").mockImplementationOnce(() => {});
    await live(() => press(skip ?? {}));
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect(at.haptics).toEqual(["reject"]);
    expect(at.said.map((s) => s.message)).toEqual(["Déjà fait"]);
    expect(await home.labels()).toContain("À faire, 2");
    await home.unmount();
  });
});

describe("Home's discovery slip (onboarding round, decision 12)", () => {
  const SLIP = "Noter, Ta dernière dépense ?";
  /** A Pocket whose setup has just ended, on a day after this release. */
  async function justSetUp() {
    at.today = "2027-01-06";
    at.now = "2027-01-06T10:00:00.000Z";
    at.world = await emptyStore(at.today as IsoDate);
    // The month starts today: nothing to start again from here.
    await store().run({ type: "settings.startDay", body: { startDay: 6 } });
    await store().run({ type: "setup.patch", body: { done: true } });
    return screen();
  }

  it("behind _Repartir d’aujourd’hui_, it asks for the last expense and opens Add", async () => {
    const home = await justSetUp();
    // The first month's own slip is in front; this one has its name behind.
    expect(await home.labels()).toContain("À faire, 2");
    expect(readDiscovery().shown).toEqual({ expense: at.today });
    await home.press("Ta dernière dépense ?");
    await home.press(SLIP);
    expect(at.went).toEqual(["/add"]);
    expect(await home.labels()).toContain(SLIP);
    await home.unmount();
  });

  it("leaves with the first expense", async () => {
    const home = await justSetUp();
    expect(await home.labels()).toContain("Ta dernière dépense ?");
    const accountId = newId();
    await store().run({
      type: "account.create",
      body: {
        id: accountId,
        name: "Courant",
        kind: "current",
        startingBalance: 100_00,
        startingDate: at.today as IsoDate,
      },
    });
    await live(() =>
      store().run({
        type: "transaction.upsert",
        id: newId(),
        body: upsertBody({
          accountId,
          lineId: null,
          date: at.today as IsoDate,
        }),
      }),
    );
    expect(rows()).toHaveLength(1);
    expect(await home.labels()).not.toContain("Ta dernière dépense ?");
    await home.unmount();
  });

  it("behind everything else: a tip comes first", async () => {
    at.kept.clear();
    forgetHeld();
    const home = await justSetUp();
    const said = await home.labels();
    const heading = said.find((s) => /^À faire, /.test(s));
    expect(heading).not.toBe("À faire, 1");
    expect(said).not.toContain(SLIP);
    await home.unmount();
  });

  it("only this month, and never for a Pocket set up before", async () => {
    const home = await justSetUp();
    await showMonth("2027-02");
    expect(await home.labels()).not.toContain(SLIP);
    await home.unmount();
    // The example world was set up before this release.
    at.world = await worldStore("2027-01-06" as IsoDate);
    sharedMonth.set(null);
    const old = await screen();
    expect(await old.labels()).not.toContain(SLIP);
    await old.unmount();
  });

  it("a tip read in Découvrir's tour leaves Home at once", async () => {
    at.kept.clear();
    forgetHeld();
    const home = await screen();
    const tips = async () =>
      (await home.labels()).filter((s) => /^Compris/.test(s)).length;
    const count = async () =>
      Number(
        (await home.labels())
          .find((s) => /^À faire, /.test(s))
          ?.replace(/\D/g, "") ?? 0,
      );
    const before = await count();
    await live(() => seeTips());
    expect(await count()).toBeLessThan(before);
    expect(await tips()).toBe(0);
    await home.unmount();
  });
});

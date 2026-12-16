// Home's banner on the phone (pocket-components § Home banner; owner round
// 2, item 9, home.md § The pending-transfers banner): the pending transfers'
// one takes the pending row's dashed outline on the page's background; one
// transfer is settled on it (its source avatar, the row's why, _Ignorer_ and
// _C’est fait_ as text buttons, spoken as the row with its custom actions);
// several read _2 virements à faire · 306,40 €_ with the total in pencil.
// The other kinds keep the quiet `surfaceContainerLow` row.
import type { HomeBanner } from "@pocket/shared";
import { corner } from "@pocket/tokens";
import { type ReactNode, type Ref, useImperativeHandle } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, flatten, render } from "@/test/native-host";

type Host = Record<string, unknown> & { ref?: Ref<unknown> };
/** The views and texts drawn, and what reading one's layout answers. */
const host = vi.hoisted(() => ({
  views: [] as unknown[],
  texts: [] as unknown[],
  rectOf: null as
    | null
    | ((props: unknown) => { width: number; height: number }),
}));
vi.mock("react-native", async () => {
  const { reactNative, Text, View } = await import("@/test/native-host");
  const rect = (props: Host) => () => ({
    getBoundingClientRect: () =>
      host.rectOf?.(props) ?? { width: 0, height: 0 },
  });
  return {
    ...reactNative,
    View: (props: Host) => {
      host.views.push(props);
      useImperativeHandle(props.ref, rect(props));
      return <View {...props} />;
    },
    Text: (props: Host) => {
      host.texts.push(props);
      useImperativeHandle(props.ref, rect(props));
      return <Text {...props} />;
    },
  };
});
const controls = vi.hoisted(() => ({
  trigger: null as Host | null,
  buttons: [] as Host[],
}));
vi.mock("../system/RingPressable", async () => {
  const { Pressable } = await import("@/test/native-host");
  return {
    RingPressable: (props: Host) => {
      controls.trigger = props;
      return <Pressable {...props} />;
    },
  };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/IconButton", async () => {
  const { Pressable } = await import("@/test/native-host");
  return {
    IconButton: (props: { label: string }) => (
      <Pressable accessibilityLabel={props.label} {...props} />
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: ({ label, ...props }: { label: string }) => {
      controls.buttons.push({ label, ...props });
      return (
        <Pressable {...props}>
          <Text>{label}</Text>
        </Pressable>
      );
    },
  };
});
/** The outline and the avatar, recorded: what the banner asks of them. */
const drawn = vi.hoisted(() => ({
  outline: null as null | Record<string, unknown>,
  avatar: null as null | Record<string, unknown>,
}));
vi.mock("../accounts/parts", () => ({
  useBox: () => [{ width: 328, height: 160 }, () => {}],
  PendingOutline: (props: Record<string, unknown>) => {
    drawn.outline = props;
    return null;
  },
  SourceAvatar: (props: Record<string, unknown>) => {
    drawn.avatar = props;
    return null;
  },
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { HomeBannerRow } = await import("./HomeChrome");
const { themeFor } = await import("../theme-map");
type Props = Parameters<typeof HomeBannerRow>[0];

const NB = " ";
const one = {
  kind: "pendingTransfers",
  icon: "pending",
  headline: `180${NB}€ à reprendre de la poche Voyage`,
  supporting: null,
  action: "Voir",
  actionLabel: "Voir",
  pending: {
    one: {},
    total: null,
    spoken: `180${NB}€ à reprendre de la poche Voyage`,
  },
} as unknown as HomeBanner;
const row = {
  id: "pt-1",
  avatar: { kind: "pot", icon: "flight", color: "blue" },
  target: { kind: "account", icon: "account_balance" },
  view: {
    why: "Pour Billets de train, payé avec la poche · depuis le 1er déc.",
    spoken:
      "Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Billets de train, depuis le 1er décembre.",
    doneLabel: "C’est fait",
    ignoreLabel: "Ignorer",
  },
} as unknown as NonNullable<Props["row"]>;
const several = {
  ...one,
  headline: "2 virements à faire",
  pending: {
    one: null,
    total: { cents: 30640, text: `306,40${NB}€` },
    spoken: "2 virements à faire, 306 euros 40 prévus",
  },
} as unknown as HomeBanner;
const close = {
  kind: "monthToClose",
  icon: "event_available",
  headline: "Novembre est terminé",
  supporting: "Clôture-le en 10 secondes.",
  action: "Clôturer",
  actionLabel: "Clôturer novembre",
} as HomeBanner;

const noop = () => {};
const banner = (props: Partial<Props>): ReturnType<typeof render> =>
  render(
    (
      <HomeBannerRow banner={one} onAction={noop} onClose={noop} {...props} />
    ) as ReactNode,
  );
const texts = (tree: ReturnType<typeof render>) =>
  tree.nodes.filter((n) => n.type === "Text" && n.text).map((n) => n.text);

afterEach(() => {
  device.fontScale = 1;
});

describe("a banner's words take two lines at most (audit M4)", () => {
  it("its action is beside the close button, its second line only spoken", () => {
    const tree = banner({ banner: close });
    const headline = tree.text("Novembre est terminé");
    expect(headline.props.numberOfLines).toBe(2);
    expect(texts(tree)).toEqual(["Novembre est terminé", "Clôturer"]);
    // Its own box, for its width, then the button.
    const action = tree.parentOf(tree.parentOf(tree.text("Clôturer")));
    const closing = tree.nodes.find(
      (n) => n.props.accessibilityLabel === "Fermer",
    );
    expect(action.parent).toBe(closing?.parent);
    expect(tree.parentOf(action).style.flexDirection).toBe("row");
  });

  it("from 130 % text, everything it says, whole, the action under it", () => {
    device.fontScale = 2;
    const tree = banner({ banner: close });
    expect(texts(tree)).toEqual([
      "Novembre est terminé",
      "Clôture-le en 10 secondes.",
      "Clôturer",
    ]);
    expect(
      tree.text("Novembre est terminé").props.numberOfLines,
    ).toBeUndefined();
  });
});

// Beside its action a headline had 120dp on a 360dp phone: _envoyée._ was
// cut, with no other line saying it.
describe("a headline that needs more than two lines beside its action", () => {
  const failed = {
    kind: "syncFailed",
    icon: "sync_problem",
    headline: "1 opération n’a pas pu être envoyée.",
    supporting: "Une phrase en plus.",
    action: "Réessayer",
    actionLabel: "Réessayer",
  } as unknown as HomeBanner;
  const draw = (b: HomeBanner) => (
    <HomeBannerRow banner={b} onAction={noop} onClose={noop} />
  );
  const last = (list: unknown[], id: string) =>
    (list as Host[]).findLast((p) => p.testID === id);
  const headline = () => last(host.texts, "banner-headline");
  /** The action's own line, when it has one. */
  const direction = () =>
    flatten(last(host.views, "banner-line")?.style).alignItems;
  /** Lays out the action, then the headline's unseen copy at `height`. */
  const layOut = async (height: number) => {
    for (const [list, id, box] of [
      [host.views, "banner-action", { width: 96, height: 48 }],
      [host.texts, "banner-measure", { width: 120, height }],
    ] as const)
      await live(() =>
        (last(list, id)?.onLayout as undefined | ((e: unknown) => void))?.({
          nativeEvent: { layout: box },
        }),
      );
  };
  beforeEach(() => {
    host.views = [];
    host.texts = [];
  });
  afterEach(() => {
    host.rectOf = null;
  });

  it("takes its action under it, whole; its second line still only spoken", async () => {
    const root = await mount(draw(failed));
    await layOut(48);
    expect(direction()).toBe("center");
    await layOut(72);
    expect(direction()).toBe("flex-start");
    expect(headline()?.numberOfLines).toBeUndefined();
    expect(
      (host.texts as Host[]).some((t) => t.children === failed.supporting),
    ).toBe(false);
    // A shorter one comes back beside its action.
    await root.rerender(draw(close));
    await layOut(48);
    expect(direction()).toBe("center");
    await root.unmount();
  });

  it("at 115 % text counts its lines at their size", async () => {
    device.fontScale = 1.15;
    const root = await mount(draw(failed));
    await layOut(2 * 24 * 1.15);
    expect(direction()).toBe("center");
    await layOut(3 * 24 * 1.15);
    expect(direction()).toBe("flex-start");
    await root.unmount();
  });

  it("is so from the first frame where the layout can be read", async () => {
    host.rectOf = (p) =>
      (p as Host).testID === "banner-measure"
        ? { width: 120, height: 72 }
        : { width: 96, height: 48 };
    const root = await mount(draw(failed));
    expect(direction()).toBe("flex-start");
    await root.unmount();
  });
});

describe("the pending transfers' banner, one transfer", () => {
  it("starts compact and the same button expands and collapses the actions", async () => {
    const tree = banner({ row });
    expect(texts(tree)).toEqual([one.headline]);
    expect(drawn.avatar).toMatchObject({ look: row.avatar, box: 32 });
    controls.buttons = [];
    const root = await mount(
      <HomeBannerRow banner={one} row={row} onAction={noop} onClose={noop} />,
    );
    try {
      const toggle = () =>
        live(() => {
          if (!controls.trigger) throw Error("missing toggle");
          (controls.trigger.onPress as () => void)();
        });
      expect(controls.trigger?.accessibilityState).toEqual({ expanded: false });
      await toggle();
      expect(drawn.outline).toMatchObject({
        radius: corner.large,
        solid: false,
      });
      expect(controls.trigger?.accessibilityState).toEqual({ expanded: true });
      expect(controls.buttons).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            label: "Ignorer",
            variant: "text",
            tone: "muted",
          }),
          expect.objectContaining({ label: "C’est fait", variant: "text" }),
        ]),
      );
      await toggle();
      expect(controls.trigger?.accessibilityState).toEqual({ expanded: false });
    } finally {
      await root.unmount();
    }
  });

  it("shows no outline while collapsed and a solid one while confirming", () => {
    drawn.outline = null;
    const tree = banner({ row });
    expect(drawn.outline).toBeNull();
    const container = tree.nodes.find(
      (n) => n.props.accessibilityLabel === row.view.spoken,
    );
    expect(container?.style.backgroundColor).toBeUndefined();
    banner({ row, confirming: true });
    expect(drawn.outline).toMatchObject({ solid: true });
  });

  it("speaks as the row, with C’est fait, Ignorer and Fermer as custom actions", () => {
    const onDone = vi.fn();
    const onIgnore = vi.fn();
    const onClose = vi.fn();
    const tree = banner({ row, onDone, onIgnore, onClose });
    const container = tree.nodes.find(
      (n) => n.props.accessibilityLabel === row.view.spoken,
    );
    expect(container?.props.accessible).toBe(true);
    expect(container?.props.accessibilityActions).toEqual([
      { name: "done", label: "C’est fait" },
      { name: "ignore", label: "Ignorer" },
      { name: "dismiss", label: "Fermer" },
    ]);
    const act = container?.props.onAccessibilityAction as (e: unknown) => void;
    act({ nativeEvent: { actionName: "done" } });
    act({ nativeEvent: { actionName: "ignore" } });
    act({ nativeEvent: { actionName: "dismiss" } });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onIgnore).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("C’est fait waits while it is being confirmed", () => {
    const tree = banner({ row, confirming: true });
    expect(
      tree.nodes.find((n) => n.props.accessibilityLabel === row.view.spoken)
        ?.props.accessibilityActions,
    ).toEqual([{ name: "dismiss", label: "Fermer" }]);
  });
});

describe("the pending transfers' banner, several", () => {
  it("reveals Voir without triggering it, then opens the list on press", async () => {
    controls.buttons = [];
    const onAction = vi.fn();
    const root = await mount(
      <HomeBannerRow banner={several} onAction={onAction} onClose={noop} />,
    );
    try {
      await live(() => {
        if (!controls.trigger) throw Error("missing toggle");
        (controls.trigger.onPress as () => void)();
      });
      const action = controls.buttons.find((button) => button.label === "Voir");
      if (!action) throw Error("missing Voir action");
      expect(onAction).not.toHaveBeenCalled();
      (action.onPress as () => void)();
      expect(onAction).toHaveBeenCalledTimes(1);
    } finally {
      await root.unmount();
    }
  });

  it("the count, then the total in pencil; spoken with prévus", () => {
    drawn.outline = null;
    const tree = banner({ banner: several });
    const { pocket } = themeFor("light");
    const total = tree.text(`306,40${NB}€`);
    expect(total.style.color).toBe(pocket.pencil);
    expect(tree.parentOf(total).text).toBe("2 virements à faire · ");
    expect(texts(tree)).not.toContain("Voir");
    expect(drawn.outline).toBeNull();
    const spoken = tree.nodes.filter(
      (n) =>
        n.props.accessibilityLabel ===
        "2 virements à faire, 306 euros 40 prévus",
    );
    expect(spoken).toHaveLength(1);
    // A stop of its own, the visible words under it not a second one.
    expect(spoken[0]?.props.accessible).toBe(true);
  });
});

describe("the other banners keep their quiet row", () => {
  it("surfaceContainerLow, no outline", () => {
    drawn.outline = null;
    const tree = banner({ banner: close });
    const { colors } = themeFor("light");
    const container = tree.nodes.find(
      (n) => n.style.backgroundColor === colors.surfaceContainerLow,
    );
    expect(container).toBeDefined();
    expect(drawn.outline).toBeNull();
  });

  // The 7c walk under TalkBack: _Novembre est terminé_ twice, the banner's
  // label then its headline, then the line on its own. One stop says them.
  it("says its headline once, with its line, in one stop", () => {
    const tree = banner({ banner: close });
    const said = tree.nodes.filter((n) =>
      String(n.props.accessibilityLabel ?? "").includes("Novembre est terminé"),
    );
    expect(said).toHaveLength(1);
    expect(said[0]?.props.accessible).toBe(true);
    expect(said[0]?.props.accessibilityLabel).toBe(
      "Novembre est terminé. Clôture-le en 10 secondes.",
    );
  });
});

// Home's offer to start the first month again (home.md § Starting again from
// today's balances; owner round 4, design §1.5): its words and two actions;
// _Plus tard_ keeps it away on this phone only, Réglages keeps the row, and a
// restart synced from another device removes both.
import type { IsoDate } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, render } from "@/test/native-host";
import { type FirstMonthStore, firstMonthStore } from "./first-month-store";

const seen = vi.hoisted(() => ({
  world: null as FirstMonthStore | null,
  kept: new Map<string, string>(),
  offer: null as null | {
    home: boolean;
    settings: { until: string } | null;
    later: () => void;
  },
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => seen.world?.controller,
  setLocalSession: () => {},
}));
vi.mock("expo-sqlite/kv-store", () => ({
  default: {
    getItemSync: (key: string) => seen.kept.get(key) ?? null,
    setItemSync: (key: string, value: string) => seen.kept.set(key, value),
  },
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: ({ label, ...props }: { label: string }) => (
      <Pressable {...props}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { RestartOffer } = await import("./RestartOffer");
const { useRestartOffer } = await import("./restart-offer");

const TODAY = "2026-12-15" as IsoDate;
function Probe() {
  seen.offer = useRestartOffer(TODAY);
  return null;
}
const offered = () => ({
  home: seen.offer?.home,
  settings: seen.offer?.settings?.until ?? null,
});

describe("the offer's card", () => {
  it("says what it does, then _Plus tard_ and _Repartir_", () => {
    device.fontScale = 1;
    const tree = render(
      <RestartOffer onLater={() => {}} onRestart={() => {}} />,
    );
    const words = tree.nodes
      .filter((n) => n.type === "Text")
      .map((n) => n.text.replace(/[  ]/g, " "));
    expect(words).toEqual([
      "Repartir de tes soldes d’aujourd’hui ?",
      "Ton mois part de ce que tu as sur tes comptes. Ton plan et tes opérations restent.",
      "Plus tard",
      "Repartir",
    ]);
    expect(tree.nodes.some((n) => n.props.testID === "icon-event_repeat")).toBe(
      true,
    );
  });
});

describe("where it shows", () => {
  beforeEach(async () => {
    seen.kept.clear();
    seen.offer = null;
    seen.world = await firstMonthStore(TODAY, { old: true });
  });

  it("on Home and in Réglages until the month's last day", async () => {
    const tree = await mount(<Probe />);
    expect(offered()).toEqual({ home: true, settings: "2027-01-04" });
    await tree.unmount();
  });

  it("_Plus tard_: not on Home again, after a restart of the app too; Réglages keeps it", async () => {
    const tree = await mount(<Probe />);
    await live(() => seen.offer?.later());
    expect(offered()).toEqual({ home: false, settings: "2027-01-04" });
    await tree.unmount();
    const again = await mount(<Probe />);
    expect(offered()).toEqual({ home: false, settings: "2027-01-04" });
    await again.unmount();
  });

  it("restarted, here or elsewhere: both go; undone, both come back", async () => {
    const world = seen.world as FirstMonthStore;
    const tree = await mount(<Probe />);
    await live(() => world.api.monthBegin({ body: world.untouched(TODAY) }));
    expect(offered()).toEqual({ home: false, settings: null });
    await live(() => world.api.monthUndoRestart());
    expect(offered()).toEqual({ home: true, settings: "2027-01-04" });
    await tree.unmount();
  });

  it("never after a setup that ended on its new last step", async () => {
    const world = await firstMonthStore(TODAY);
    await world.api.monthBegin({ body: world.untouched(TODAY) });
    seen.world = world;
    const tree = await mount(<Probe />);
    expect(offered()).toEqual({ home: false, settings: null });
    await tree.unmount();
  });
});

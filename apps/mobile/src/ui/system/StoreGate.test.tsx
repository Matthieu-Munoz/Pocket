// The one gate between a screen and the local store (audit RC21, RA-02,
// AS-13): blank for 300 ms, then the skeleton; the one failure sentence
// (not about the server) with _Réessayer_, which opens the store again;
// the screen once the data is there.
import { FAILURE_COPY } from "@pocket/shared";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";

const open = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("@/data/local-store/device", () => ({
  localController: () => ({ open }),
}));
vi.mock("../pocket/EmptyState", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    EmptyState: (p: { title: string; action: React.ReactNode }) => (
      <View testID="empty">
        <Text>{p.title}</Text>
        {p.action}
      </View>
    ),
  };
});
vi.mock("./Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: (p: { label: string; onPress: () => void }) => (
      <Pressable testID="retry" onPress={p.onPress}>
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});

const { SKELETON_AFTER_MS, StoreGate, storePhase } = await import(
  "./StoreGate"
);
const { View, Text } = await import("@/test/native-host");
const skeleton = <View testID="skeleton" />;
/** How many skeletons are drawn now. */
const gate = { skeletons: 0 };
function Skeleton() {
  useEffect(() => {
    gate.skeletons++;
    return () => {
      gate.skeletons--;
    };
  }, []);
  return null;
}

describe("StoreGate", () => {
  it("is blank under 300 ms, then the skeleton", () => {
    const early = render(
      <StoreGate data={null} failed={false} skeleton={skeleton}>
        {() => <Text>Screen</Text>}
      </StoreGate>,
    );
    expect(early.nodes).toHaveLength(0);
  });

  it("hands a skeleton that had shown over to the content (AF3)", async () => {
    vi.useFakeTimers();
    gate.skeletons = 0;
    const at = (data: string | null) => (
      <StoreGate data={data} failed={false} skeleton={<Skeleton />}>
        {(d) => <Text>{d}</Text>}
      </StoreGate>
    );
    const root = await mount(at(null));
    await live(() => vi.advanceTimersByTime(SKELETON_AFTER_MS - 1));
    expect(gate.skeletons).toBe(0);
    await live(() => vi.advanceTimersByTime(1));
    expect(gate.skeletons).toBe(1);
    await root.rerender(at("Courses"));
    expect(gate.skeletons).toBe(1);
    await live(() => vi.advanceTimersByTime(150));
    expect(gate.skeletons).toBe(0);
    await root.unmount();

    // Data within the 300 ms: no skeleton, before or after.
    const quick = await mount(at(null));
    await quick.rerender(at("Courses"));
    await live(() => vi.advanceTimersByTime(1000));
    expect(gate.skeletons).toBe(0);
    await quick.unmount();
    vi.useRealTimers();
  });

  it("says the store failed, not the server, and Réessayer opens it again", async () => {
    const tree = render(
      <StoreGate data={null} failed skeleton={skeleton}>
        {() => <Text>Screen</Text>}
      </StoreGate>,
    );
    expect(tree.text(FAILURE_COPY.sentence)).toBeTruthy();
    expect(tree.text(FAILURE_COPY.retry)).toBeTruthy();
    const retry = tree.nodes.find((n) => n.props.testID === "retry");
    if (!retry) throw new Error("no retry");
    (retry.props.onPress as () => void)();
    await vi.waitFor(() => expect(open).toHaveBeenCalled());
  });

  it("draws the screen from the data once it's there", () => {
    const tree = render(
      <StoreGate data={{ name: "Courses" }} failed={false} skeleton={skeleton}>
        {(d) => <Text>{d.name}</Text>}
      </StoreGate>,
    );
    expect(tree.nodes.map((n) => n.text)).toEqual(["Courses"]);
  });

  it("reads a store phase", () => {
    expect(storePhase({ phase: "failed" })).toBe(true);
    expect(storePhase({ phase: "opening" })).toBe(false);
  });
});

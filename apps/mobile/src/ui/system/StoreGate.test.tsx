// The one gate between a screen and the local store (audit RC21, RA-02,
// AS-13): blank for 300 ms, then the skeleton; the one failure sentence
// (not about the server) with _Réessayer_, which opens the store again;
// the screen once the data is there.
import { FAILURE_COPY } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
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

const { Delayed, StoreGate, storePhase } = await import("./StoreGate");
const { View, Text } = await import("@/test/native-host");
const skeleton = <View testID="skeleton" />;

describe("StoreGate", () => {
  it("is blank under 300 ms, then the skeleton", () => {
    const early = render(
      <StoreGate data={null} failed={false} skeleton={skeleton}>
        {() => <Text>Screen</Text>}
      </StoreGate>,
    );
    expect(early.nodes).toHaveLength(0);
    // What shows once the 300 ms are up: the skeleton, through `Delayed`.
    const waiting = StoreGate({
      data: null,
      failed: false,
      skeleton,
      children: () => null,
    }) as { type: unknown; props: { children: unknown } };
    expect(waiting.type).toBe(Delayed);
    expect(waiting.props.children).toBe(skeleton);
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

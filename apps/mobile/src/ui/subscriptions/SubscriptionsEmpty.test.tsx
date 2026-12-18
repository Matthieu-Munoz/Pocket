// Abonnements with none yet is the lock's `.nil` (RC13, abonnements/
// rap.css:17): EmptyState's lock variant, the sentence over _Ajouter un
// abonnement_ (a primary button in the lock).
import { SUBSCRIPTIONS_COPY } from "@pocket/shared";
import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../pocket/EmptyState", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    EmptyState: (p: { variant: string; title: string; action: never }) => (
      <View testID={`empty-${p.variant}`}>
        <Text>{p.title}</Text>
        {p.action}
      </View>
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    Button: (p: { variant: string; label: string; onPress: () => void }) => (
      <Text testID={`button-${p.variant}`} onPress={p.onPress}>
        {p.label}
      </Text>
    ),
  };
});

const { SubscriptionsEmpty } = await import("./SubscriptionsEmpty");

it("draws the lock variant with the add button", () => {
  const onAdd = vi.fn();
  const tree = render(<SubscriptionsEmpty onAdd={onAdd} />);
  expect(tree.nodes.some((n) => n.props.testID === "empty-lock")).toBe(true);
  expect(tree.text(SUBSCRIPTIONS_COPY.empty)).toBeDefined();
  const add = tree.text(SUBSCRIPTIONS_COPY.add);
  expect(add.props.testID).toBe("button-primary");
  (add.props.onPress as () => void)();
  expect(onAdd).toHaveBeenCalled();
});

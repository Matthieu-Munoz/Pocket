// Activité's empty month is the lock's `.nil` (RC13): EmptyState's lock
// variant, _Rien ce mois-ci pour l’instant_ over one tonal button.
import type { IsoDate, MonthKey } from "@pocket/shared";
import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

const seen = vi.hoisted(() => ({ press: () => {}, add: vi.fn() }));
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
    Button: (p: { variant: string; label: string; onPress: () => void }) => {
      seen.press = p.onPress;
      return <Text testID={`button-${p.variant}`}>{p.label}</Text>;
    },
  };
});
vi.mock("./routes", () => ({ openAddOn: seen.add, openPlan: vi.fn() }));

const { EmptyMonth } = await import("./EmptyMonth");

it("draws the lock variant with one tonal button", () => {
  const past = render(
    <EmptyMonth
      month={"2026-11" as MonthKey}
      future={false}
      planLabel="x"
      addOn={"2026-11-30" as IsoDate}
    />,
  );
  expect(past.nodes.some((n) => n.props.testID === "empty-lock")).toBe(true);
  expect(past.text("Rien ce mois-ci pour l’instant")).toBeDefined();
  expect(past.text("Ajouter une dépense").props.testID).toBe("button-tonal");
  // Add opens on the month shown, not on today (LG-45).
  seen.press();
  expect(seen.add).toHaveBeenCalledWith({ date: "2026-11-30" });
  const future = render(
    <EmptyMonth
      month={"2027-01" as MonthKey}
      future
      planLabel="Voir le plan de janvier"
      addOn={null}
    />,
  );
  expect(future.text("Voir le plan de janvier").props.testID).toBe(
    "button-tonal",
  );
});

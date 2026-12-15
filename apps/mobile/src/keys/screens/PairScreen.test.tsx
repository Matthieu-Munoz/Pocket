// A new phone's pairing page (pairing.md § Android layout: a new phone;
// ledger G-17): it is itself a phone, so its first step names the other one.
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  router: {},
  useLocalSearchParams: () => ({}),
}));
vi.mock("@/data/local-store", () => ({ useRelaySync: () => ({}) }));
vi.mock("@/ui/system/Button", () => ({ Button: () => null }));
vi.mock("../first-sync", () => ({ firstSyncShows: () => false }));
vi.mock("../parts", async () => {
  const { Text, View } = await import("@/test/native-host");
  return {
    FirstSyncProgress: () => null,
    Page: ({ children }: { children: React.ReactNode }) => (
      <View>{children}</View>
    ),
    Para: ({ children }: { children: React.ReactNode }) => (
      <Text>{children}</Text>
    ),
    QrImage: () => null,
  };
});
vi.mock("../services", () => ({}));

const { PairScreen } = await import("./PairScreen");

describe("a new phone's steps", () => {
  it("start with the other phone", () => {
    const steps = render(<PairScreen />)
      .nodes.filter((n) => /^\d\. /.test(n.text))
      .map((n) => n.text);
    expect(steps).toEqual([
      "1. Ouvre Pocket sur ton autre téléphone.",
      "2. Va dans Réglages › Appareils › Ajouter un appareil.",
      "3. Scanne ce code.",
    ]);
  });
});

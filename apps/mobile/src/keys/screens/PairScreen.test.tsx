// A new phone's pairing page (pairing.md § Android layout: a new phone;
// ledger G-17): it is itself a phone, so its first step names the other one.
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
const params = vi.hoisted(() => ({ etat: undefined as string | undefined }));
const pushed = vi.hoisted(() => [] as string[]);
vi.mock("expo-router", () => ({
  useFocusEffect: () => {},
  router: { push: (to: string) => pushed.push(to) },
  useLocalSearchParams: () => params,
}));
vi.mock("@/data/local-store", () => ({ useRelaySync: () => ({}) }));
vi.mock("@/ui/system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: (p: { label: string; onPress: () => void }) => (
      <Pressable onPress={p.onPress} label={p.label}>
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("@/ui/account/SignOutButton", async () => {
  const { Pressable } = await import("@/test/native-host");
  return { SignOutButton: () => <Pressable label="Se déconnecter" /> };
});
vi.mock("@/ui/plan/useOnline", () => ({ useOnline: () => true }));
vi.mock("@/ui/theme", () => ({ useTheme: () => ({ pocket: {} }) }));
vi.mock("../first-sync", () => ({ firstSyncShows: () => false }));
vi.mock("../parts", async () => {
  const { Text, View } = await import("@/test/native-host");
  return {
    Appear: ({ children }: { children: React.ReactNode }) => children,
    PAGE_GAP: 16,
    FirstSyncProgress: () => null,
    Page: (p: { children: React.ReactNode; footer: React.ReactNode }) => (
      <View>
        {p.children}
        {p.footer}
      </View>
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

describe("the ways out of the page", () => {
  const buttons = () =>
    render(<PairScreen />).nodes.filter((n) => n.type === "Pressable");
  const names = () => buttons().map((n) => n.props.label);

  it("the 12 words, and signing out of the wrong Google account (SY-44)", () => {
    params.etat = undefined;
    expect(names()).toEqual(["J’ai mes 12 mots", "Se déconnecter"]);
  });

  it("the key missing after a transfer: a backup restores it too (SY-55)", () => {
    params.etat = "cle";
    expect(names()).toEqual([
      "J’ai mes 12 mots",
      "Restaurer une sauvegarde",
      "Se déconnecter",
    ]);
    const press = buttons()[1]?.props.onPress as (() => void) | undefined;
    press?.();
    expect(pushed).toEqual(["/restore"]);
  });
});

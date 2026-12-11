// The start-day sheet and its dialog (settings.md § Start day; 09-content
// § Settings, § Confirmations; patterns § Computed results; D31).
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { type HostNode, render, type Tree } from "@/test/native-host";
import { themeFor } from "../theme-map";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
// The sheet: its title, fields, then the action area (as FormSheet lays it out).
vi.mock("../plan/FormSheet", async () => {
  const { View, Text, Pressable } = await import("@/test/native-host");
  return {
    FormSheet: (p: {
      title: string;
      dirty: boolean;
      children: ReactNode;
      action: (close: () => void) => ReactNode;
    }) => (
      <View testID="sheet" dirty={p.dirty}>
        <Text>{p.title}</Text>
        <View testID="fields">{p.children}</View>
        <View testID="action">{p.action(() => {})}</View>
      </View>
    ),
    SheetButton: (p: { label: string; onPress: () => void }) => (
      <Pressable testID="sheet-button" onPress={p.onPress}>
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../system/RadioGroup", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    RadioGroup: (p: {
      legend: string;
      value: string;
      options: { value: string; label: string }[];
    }) => (
      <View testID="radio" legend={p.legend} value={p.value}>
        {p.options.map((o) => (
          <Text key={o.value}>{o.label}</Text>
        ))}
      </View>
    ),
  };
});
vi.mock("../system/SelectField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    SelectField: (p: { label: string; value: string }) => (
      <View testID="day-select" label={p.label} value={p.value} />
    ),
  };
});
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View, Text, Pressable } = await import("@/test/native-host");
  const slot =
    (name: string) =>
    ({ children }: { children: ReactNode }) => (
      <View testID={`dialog-${name}`}>{children}</View>
    );
  return {
    AlertDialog: Object.assign(
      ({ children }: { children: ReactNode }) => (
        <View testID="alert-dialog">{children}</View>
      ),
      {
        Title: slot("title"),
        Text: slot("text"),
        ConfirmButton: slot("confirm"),
        DismissButton: slot("dismiss"),
      },
    ),
    Text: ({ children }: { children: ReactNode }) => <Text>{children}</Text>,
    TextButton: (p: { onClick: () => void; children: ReactNode }) => (
      <Pressable onPress={p.onClick}>{p.children}</Pressable>
    ),
  };
});
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  const chain: Record<string, () => unknown> = {};
  for (const name of [
    "springify",
    "damping",
    "stiffness",
    "mass",
    "reduceMotion",
  ])
    chain[name] = () => chain;
  return {
    default: { View, Text },
    FadeIn: chain,
    ReduceMotion: { Never: "never" },
  };
});
vi.mock("../system/PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});

const { StartDayDialog, StartDaySheet, pickedDay } = await import(
  "./StartDaySheet"
);

const byTestId = (tree: Tree, id: string): HostNode => {
  const found = tree.nodes.find((n) => n.props.testID === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};
function within(tree: Tree, node: HostNode, ancestor: HostNode): boolean {
  let at: HostNode | undefined = node;
  while (at) {
    if (at.id === ancestor.id) return true;
    const parent: number | null = at.parent;
    at = tree.nodes.find((n) => n.id === parent);
  }
  return false;
}

const SENTENCE = "Janvier ira du 5 janvier au 31 janvier.";

describe("StartDaySheet", () => {
  const sheet = (choice: "1" | "5" | "other", dirty = false) =>
    render(
      <StartDaySheet
        form={{ choice, other: 27 }}
        dirty={dirty}
        sentence={SENTENCE}
        onChange={() => {}}
        onSave={() => {}}
        onClose={() => {}}
      />,
    );

  it("offers the three choices, titled _Début du mois_", () => {
    const tree = sheet("5");
    expect(tree.text("Début du mois")).toBeTruthy();
    for (const label of ["Le 1er du mois", "Le 5", "Un autre jour"])
      expect(tree.text(label)).toBeTruthy();
    expect(byTestId(tree, "radio").props.value).toBe("5");
    expect(tree.nodes.some((n) => n.props.testID === "day-select")).toBe(false);
  });

  it("shows the day select for _Un autre jour_", () => {
    const tree = sheet("other");
    expect(byTestId(tree, "day-select").props).toMatchObject({
      label: "Un autre jour",
      value: "27",
    });
  });

  it("pins the live sentence above the one full-width _Enregistrer_, no _Annuler_", () => {
    const tree = sheet("1");
    const action = byTestId(tree, "action");
    const sentence = tree.text(SENTENCE);
    expect(within(tree, sentence, action)).toBe(true);
    // The kit's result strip: ink `bodyMedium`, spoken by its polite live region.
    expect(sentence.style).toMatchObject({
      fontFamily: "PocketText-Regular",
      fontSize: 14,
      lineHeight: 20,
      color: themeFor("light").colors.onSurface,
    });
    const live = tree.nodes.find(
      (n) => n.props.accessibilityLiveRegion === "polite",
    );
    expect(live?.props.accessibilityLabel).toBe(SENTENCE);
    expect(live && within(tree, live, action)).toBe(true);
    const button = byTestId(tree, "sheet-button");
    expect(within(tree, button, action)).toBe(true);
    expect(sentence.id).toBeLessThan(button.id);
    expect(tree.text("Enregistrer")).toBeTruthy();
    expect(tree.nodes.some((n) => n.text === "Annuler")).toBe(false);
  });

  it("asks before leaving with a new day picked", () => {
    expect(byTestId(sheet("1", true), "sheet").props.dirty).toBe(true);
  });
});

describe("pickedDay", () => {
  it("reads the choice, or the other day", () => {
    expect(pickedDay({ choice: "1", other: 27 })).toBe(1);
    expect(pickedDay({ choice: "5", other: 27 })).toBe(5);
    expect(pickedDay({ choice: "other", other: 12 })).toBe(12);
  });
});

describe("StartDayDialog", () => {
  it("asks _Changer le début du mois ?_ with the transition, _Changer_ and _Annuler_", () => {
    const body =
      "Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er.";
    const tree = render(
      <StartDayDialog body={body} onChange={() => {}} onCancel={() => {}} />,
    );
    expect(
      within(
        tree,
        tree.text("Changer le début du mois ?"),
        byTestId(tree, "dialog-title"),
      ),
    ).toBe(true);
    expect(within(tree, tree.text(body), byTestId(tree, "dialog-text"))).toBe(
      true,
    );
    expect(
      within(tree, tree.text("Changer"), byTestId(tree, "dialog-confirm")),
    ).toBe(true);
    expect(
      within(tree, tree.text("Annuler"), byTestId(tree, "dialog-dismiss")),
    ).toBe(true);
  });
});

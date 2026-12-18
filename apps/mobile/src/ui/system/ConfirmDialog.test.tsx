// The one confirmation dialog (AS-14): its title, body, the confirm side in
// `error` when it destroys, an alternative before it, and the dismiss side.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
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
      (p: { children: ReactNode; onDismissRequest: () => void }) => (
        <View testID="alert-dialog" onDismissRequest={p.onDismissRequest}>
          {p.children}
        </View>
      ),
      {
        Title: slot("title"),
        Text: slot("text"),
        ConfirmButton: slot("confirm"),
        DismissButton: slot("dismiss"),
      },
    ),
    Column: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    Row: ({ children }: { children: ReactNode }) => (
      <View testID="row">{children}</View>
    ),
    Text: ({ children, style }: { children: ReactNode; style?: object }) => (
      <Text style={style}>{children}</Text>
    ),
    TextButton: (p: {
      onClick: () => void;
      enabled?: boolean;
      colors?: { contentColor?: string };
      children: ReactNode;
    }) => (
      <Pressable
        onPress={p.onClick}
        disabled={p.enabled === false}
        color={p.colors?.contentColor}
      >
        {p.children}
      </Pressable>
    ),
  };
});

const { ConfirmDialog } = await import("./ConfirmDialog");
const { themeFor } = await import("../theme-map");
const { colors } = themeFor("light");

describe("ConfirmDialog", () => {
  it("draws a destructive confirm in error, with an alternative before it", () => {
    const onArchive = vi.fn();
    const tree = render(
      <ConfirmDialog
        title="Supprimer « Courses » ?"
        body="12 opérations y sont rangées."
        alternative={{ label: "Archiver", onPress: onArchive }}
        confirm="Supprimer"
        cancel="Annuler"
        destructive
        onConfirm={() => {}}
        onClose={() => {}}
      />,
    );
    const confirm = tree.nodes.find((n) => n.props.testID === "dialog-confirm");
    const buttons = tree.nodes.filter(
      (n) => n.type === "Pressable" && n.parent !== null,
    );
    const [archive, remove, cancel] = buttons;
    if (!archive) throw new Error("no buttons");
    expect(tree.text("Supprimer « Courses » ?")).toBeTruthy();
    expect(tree.text("12 opérations y sont rangées.")).toBeTruthy();
    expect(tree.parentOf(tree.parentOf(archive)).id).toBe(confirm?.id);
    expect(archive?.props.color).toBeUndefined();
    expect(remove?.props.color).toBe(colors.error);
    expect(cancel?.props.color).toBeUndefined();
    (archive.props.onPress as () => void)();
    expect(onArchive).toHaveBeenCalled();
  });

  it("titles in the M3 dialog headline, the body in body size", async () => {
    const { textStyle } = await import("../fonts");
    const tree = render(
      <ConfirmDialog
        title="Rouvrir novembre ?"
        body="Tu pourras le clôturer à nouveau."
        confirm="Rouvrir"
        cancel="Annuler"
        onConfirm={() => {}}
        onClose={() => {}}
      />,
    );
    expect(tree.text("Rouvrir novembre ?").style).toMatchObject(
      textStyle("headlineSmall"),
    );
    expect(
      tree.text("Tu pourras le clôturer à nouveau.").style?.fontSize,
    ).not.toBe(textStyle("headlineSmall").fontSize);
  });

  it("closes from the dismiss side and from outside", () => {
    const onClose = vi.fn();
    const tree = render(
      <ConfirmDialog
        title="Rouvrir novembre ?"
        confirm="Rouvrir"
        cancel="Annuler"
        confirmEnabled={false}
        onConfirm={() => {}}
        onClose={onClose}
      />,
    );
    expect(tree.nodes.some((n) => n.props.testID === "dialog-text")).toBe(
      false,
    );
    const [confirm, cancel] = tree.nodes.filter((n) => n.type === "Pressable");
    expect(confirm?.props.disabled).toBe(true);
    expect(confirm?.props.color).toBeUndefined();
    const dialog = tree.nodes.find((n) => n.props.testID === "alert-dialog");
    for (const close of [cancel?.props.onPress, dialog?.props.onDismissRequest])
      (close as () => void)();
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("sets several paragraphs and native content in one column", () => {
    const tree = render(
      <ConfirmDialog
        title="Ajouter cet appareil ?"
        body={["Seulement s’il est près de toi.", "Il lira ton budget."]}
        content={null}
        confirm="Ajouter"
        cancel="Annuler"
        onConfirm={() => {}}
        onClose={() => {}}
      />,
    );
    expect(tree.text("Seulement s’il est près de toi.")).toBeTruthy();
    expect(tree.text("Il lira ton budget.")).toBeTruthy();
  });
});

// The account's confirmations on Android (settings.md § Compte Google; audit
// item 16, decided 15 December): a confirmation that needs the typed word is a
// form sheet with Pocket's field and one primary button, never an
// AlertDialog; the plain sign-out stays a dialog.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { type HostNode, render, type Tree } from "@/test/native-host";
import type { SignOutDialog as SignOutDialogView } from "./account-model";
import { ACCOUNT_COPY as C } from "./copy";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("@/data/auth", () => ({
  isConfirmWord: (s: string) => s.trim().toUpperCase() === "SUPPRIMER",
}));
/** The typed field, as last drawn. */
const field = vi.hoisted(() => ({
  value: undefined as string | undefined,
  type: (_: string) => {},
}));
/** The sheet's own close (its slide down, then `onClose`). */
const sheetClosed = vi.hoisted(() => ({ count: 0 }));
vi.mock("../system/FormSheet", async () => {
  const { View, Text, Pressable } = await import("@/test/native-host");
  return {
    FormSheet: (p: {
      title: string;
      dirty: boolean;
      prose?: boolean;
      children: ReactNode;
      onClose: () => void;
      action: (close: () => void) => ReactNode;
    }) => (
      <View testID="sheet" dirty={p.dirty} prose={p.prose} onClose={p.onClose}>
        <Text>{p.title}</Text>
        <View testID="fields">{p.children}</View>
        <View testID="action">
          {p.action(() => {
            sheetClosed.count++;
          })}
        </View>
      </View>
    ),
    SheetButton: (p: {
      label: string;
      disabled?: boolean;
      onPress: () => void;
    }) => (
      <Pressable
        testID="sheet-button"
        disabled={p.disabled}
        onPress={p.onPress}
      >
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../system/TextField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    TextField: (p: {
      label: string;
      value?: string;
      onChangeText: (text: string) => void;
    }) => {
      field.value = p.value;
      field.type = p.onChangeText;
      return <View testID="typed-field" label={p.label} value={p.value} />;
    },
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: (p: { label: string; variant: string }) => (
      <Pressable testID={`button-${p.variant}`}>
        <Text>{p.label}</Text>
      </Pressable>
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
    Column: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    Text: ({ children }: { children: ReactNode }) => <Text>{children}</Text>,
    TextButton: (p: { onClick: () => void; children: ReactNode }) => (
      <Pressable onPress={p.onClick}>{p.children}</Pressable>
    ),
    OutlinedTextField: Object.assign(() => <View testID="compose-field" />, {
      Label: slot("label"),
    }),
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

const { SignOutDialog, DeleteAccountDialog, TypedConfirmSheet } = await import(
  "./AccountDialogs"
);

const byTestId = (tree: Tree, id: string): HostNode | undefined =>
  tree.nodes.find((n) => n.props.testID === id);

const unsent: SignOutDialogView = {
  title: "Se déconnecter ?",
  body: [
    "Ton budget reste sur ce téléphone.",
    "2 modifications pas encore envoyées.",
  ],
  confirm: "Se déconnecter",
  confirmIsError: true,
  typed: true,
  backup: null,
  exportData: "Exporter mes données",
  showWords: null,
};
const plain: SignOutDialogView = {
  ...unsent,
  body: ["Ton budget reste sur ce téléphone."],
  confirmIsError: false,
  typed: false,
  exportData: null,
};
const noop = () => {};

describe("SignOutDialog", () => {
  it("nothing unsent: the plain dialog, its own text buttons", () => {
    const tree = render(
      <SignOutDialog
        dialog={plain}
        onConfirm={noop}
        onBackup={noop}
        onExport={noop}
        onShowWords={() => {}}
        onClose={noop}
      />,
    );
    expect(byTestId(tree, "alert-dialog")).toBeTruthy();
    expect(byTestId(tree, "sheet")).toBeUndefined();
  });

  it("with the typed word: a form sheet, Pocket's field, the export, one primary _Se déconnecter_, no _Annuler_", () => {
    const tree = render(
      <SignOutDialog
        dialog={unsent}
        onConfirm={noop}
        onBackup={noop}
        onExport={noop}
        onShowWords={() => {}}
        onClose={noop}
      />,
    );
    expect(byTestId(tree, "alert-dialog")).toBeUndefined();
    expect(byTestId(tree, "compose-field")).toBeUndefined();
    expect(byTestId(tree, "sheet")?.props.dirty).toBe(false);
    expect(tree.text("Se déconnecter ?")).toBeTruthy();
    expect(tree.text("2 modifications pas encore envoyées.")).toBeTruthy();
    expect(tree.text("Exporter mes données")).toBeTruthy();
    expect(byTestId(tree, "typed-field")?.props.label).toBe(
      "Écris SUPPRIMER pour confirmer",
    );
    const button = byTestId(tree, "sheet-button");
    expect(button?.props.disabled).toBe(true);
    expect(tree.nodes.some((n) => n.text === "Annuler")).toBe(false);
  });
});

it("the question changes under the word: it is typed again for what is read now", async () => {
  const { live, mount } = await import("@/test/live-render");
  const at = (dialog: SignOutDialogView) => (
    <SignOutDialog
      dialog={dialog}
      onConfirm={noop}
      onBackup={noop}
      onExport={noop}
      onClose={noop}
    />
  );
  const root = await mount(at(unsent));
  await live(() => field.type("SUPPRIMER"));
  expect(field.value).toBe("SUPPRIMER");
  await root.rerender(at({ ...unsent }));
  expect(field.value).toBe("SUPPRIMER");
  await root.rerender(at({ ...unsent, body: ["3 modifications."] }));
  expect(field.value).toBe("");
  await root.unmount();
});

describe("TypedConfirmSheet", () => {
  const sheet = (typed: string) =>
    render(
      <TypedConfirmSheet
        title="Supprimer ton compte ?"
        body={["Ton compte sera supprimé dans 30 jours."]}
        confirm="Supprimer"
        typed={typed}
        onTyped={noop}
        onConfirm={noop}
        onClose={noop}
      />,
    );

  it("its title on the paragraphs' edge: a sheet of prose (MF-1)", () => {
    expect(byTestId(sheet(""), "sheet")?.props.prose).toBe(true);
  });

  it("the button waits for the word", () => {
    expect(byTestId(sheet(""), "sheet-button")?.props.disabled).toBe(true);
    expect(byTestId(sheet("SUPP"), "sheet-button")?.props.disabled).toBe(true);
    expect(byTestId(sheet("SUPPRIMER"), "sheet-button")?.props.disabled).toBe(
      false,
    );
  });
});

describe("TypedConfirmSheet's action", () => {
  it("closes the sheet first (its slide down), then confirms: not the sheet ripped away", () => {
    const confirmed = vi.fn();
    const closed = vi.fn();
    sheetClosed.count = 0;
    const tree = render(
      <TypedConfirmSheet
        title="Supprimer ton compte ?"
        body={["Ton compte sera supprimé dans 30 jours."]}
        confirm="Supprimer"
        typed="SUPPRIMER"
        onTyped={noop}
        onConfirm={confirmed}
        onClose={closed}
      />,
    );
    const button = byTestId(tree, "sheet-button");
    if (!button) throw new Error("no button");
    (button.props.onPress as () => void)();
    expect(sheetClosed.count).toBe(1);
    expect(confirmed).not.toHaveBeenCalled();
    // The sheet is down: its onClose confirms, once, and isn't a dismissal.
    const sheet = byTestId(tree, "sheet");
    if (!sheet) throw new Error("no sheet");
    (sheet.props.onClose as () => void)();
    expect(confirmed).toHaveBeenCalledOnce();
    expect(closed).not.toHaveBeenCalled();
  });

  it("dismissed (drag, back, scrim): onClose, nothing confirmed", () => {
    const confirmed = vi.fn();
    const closed = vi.fn();
    const tree = render(
      <TypedConfirmSheet
        title="Supprimer ton compte ?"
        body={[]}
        confirm="Supprimer"
        typed=""
        onTyped={noop}
        onConfirm={confirmed}
        onClose={closed}
      />,
    );
    const sheet = byTestId(tree, "sheet");
    if (!sheet) throw new Error("no sheet");
    (sheet.props.onClose as () => void)();
    expect(closed).toHaveBeenCalledOnce();
    expect(confirmed).not.toHaveBeenCalled();
  });
});

describe("DeleteAccountDialog", () => {
  it("a form sheet too: title, body, the field, one primary _Supprimer_", () => {
    const tree = render(
      <DeleteAccountDialog onConfirm={noop} onClose={noop} />,
    );
    expect(byTestId(tree, "alert-dialog")).toBeUndefined();
    expect(byTestId(tree, "sheet")).toBeTruthy();
    expect(tree.text(C.deleteTitle)).toBeTruthy();
    expect(tree.text(C.deleteBody)).toBeTruthy();
    expect(byTestId(tree, "typed-field")).toBeTruthy();
    const button = byTestId(tree, "sheet-button");
    expect(button?.props.disabled).toBe(true);
    expect(tree.text("Supprimer")).toBeTruthy();
    expect(tree.nodes.some((n) => n.text === "Annuler")).toBe(false);
  });
});

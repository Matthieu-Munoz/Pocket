// _Renommer_ (devices.md § States, SY-22): refused or offline, the dialog
// keeps the name and says why under it.
import { ApiError, DEVICE_LABEL_MAX } from "@pocket/shared";
import { createElement } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Props = Record<string, unknown> & { children?: React.ReactNode };
const seen = vi.hoisted(() => ({
  dialog: {} as Record<string, unknown>,
  field: {} as Record<string, unknown>,
  texts: [] as unknown[],
  covers: [] as boolean[],
}));
vi.mock("../../modules/pocket-secure", () => ({
  setCoversRefused: async (on: boolean) => void seen.covers.push(on),
}));
vi.mock("react-native", () => ({
  AccessibilityInfo: { announceForAccessibility() {} },
}));
vi.mock("@expo/ui/jetpack-compose", () => {
  const pass = (p: Props) => p.children;
  const OutlinedTextField = Object.assign(
    (p: Props) => {
      seen.field = p;
      return p.children;
    },
    { Label: pass, SupportingText: pass },
  );
  return {
    Checkbox: () => null,
    OutlinedTextField,
    Row: pass,
    Text: (p: Props) => {
      seen.texts.push(p.children);
      return null;
    },
    useNativeState: (v: unknown) => v,
  };
});
vi.mock("@expo/ui/jetpack-compose/modifiers", () => ({
  toggleable: () => ({}),
}));
vi.mock("@/ui/theme", () => ({ useTheme: () => ({ colors: {} }) }));
vi.mock("@/ui/system/ConfirmDialog", () => ({
  ConfirmDialog: (p: Props & { content: React.ReactNode }) => {
    seen.dialog = p;
    return p.content;
  },
}));

const { APPROVE_AFTER_MS, ApproveDialog, RenameDialog } = await import(
  "./dialogs"
);

beforeEach(() => {
  seen.texts = [];
});

const type = (text: string) =>
  live(() => (seen.field.onValueChange as (t: string) => void)(text));
const confirm = () => live(() => (seen.dialog.onConfirm as () => void)());

it("offline: the note under the field, the name still there to save again", async () => {
  const saved: string[] = [];
  let answer: Error | null = new Error("offline");
  const root = await mount(
    createElement(RenameDialog, {
      label: "Pixel 8",
      onSave: async (label: string) => {
        saved.push(label);
        if (answer) throw answer;
      },
      onClose() {},
    }),
  );
  await type("  Téléphone ");
  await confirm();
  expect(saved).toEqual(["Téléphone"]);
  expect(seen.texts).toContain("Disponible en ligne");
  expect(seen.field.isError).toBe(true);
  expect(seen.dialog.confirmEnabled).toBe(true);

  // Refused by the server: its own words.
  answer = new ApiError(400, "invalid", "Trop long.");
  seen.texts = [];
  await confirm();
  expect(saved).toHaveLength(2);
  expect(seen.texts).toContain("Trop long.");
  expect(seen.texts).not.toContain("Disponible en ligne");
  expect(seen.field.isError).toBe(true);
  await root.unmount();
});

it("no name, or one too long: nothing to save", async () => {
  const onSave = vi.fn(async () => {});
  const root = await mount(
    createElement(RenameDialog, { label: "Pixel 8", onSave, onClose() {} }),
  );
  for (const name of ["   ", "a".repeat(DEVICE_LABEL_MAX + 1)]) {
    await type(name);
    expect(seen.dialog.confirmEnabled).toBe(false);
    await confirm();
  }
  expect(onSave).not.toHaveBeenCalled();
  await root.unmount();
});

it("_Ajouter_ from a link waits a moment, from the scanner it doesn't; no other app covers it meanwhile", async () => {
  vi.useFakeTimers();
  try {
    const props = { label: "Pixel 8", onApprove() {}, onClose() {} };
    const byHand = await mount(createElement(ApproveDialog, props));
    expect(seen.dialog.confirmEnabled).toBe(true);
    await byHand.unmount();
    seen.covers = [];
    const root = await mount(
      createElement(ApproveDialog, { ...props, fromLink: true }),
    );
    expect(seen.dialog.confirmEnabled).toBe(false);
    expect(seen.covers).toEqual([true]);
    // Asked again once the dialog's own window is there.
    await live(() => vi.advanceTimersByTimeAsync(100));
    expect(seen.covers).toEqual([true, true]);
    await live(() => vi.advanceTimersByTimeAsync(APPROVE_AFTER_MS - 101));
    expect(seen.dialog.confirmEnabled).toBe(false);
    await live(() => vi.advanceTimersByTimeAsync(1));
    expect(seen.dialog.confirmEnabled).toBe(true);
    expect(seen.covers.at(-1)).toBe(true);
    await root.unmount();
    expect(seen.covers.at(-1)).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

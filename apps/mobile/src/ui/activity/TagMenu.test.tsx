// A tag's menu on Android (LG-69, SY-29, SY-30), over a real store: the
// rename's sheet asks before it drops a typed name, and refuses an empty one;
// the delete is done at once; each answers with _Annuler_.
import type { Tag } from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { type WorldStore, worldStore } from "../home/test-store";

type Item = { label: string; danger?: boolean; onPress: () => void };
type Snack = {
  message: string;
  action?: { label: string; onPress: () => void };
};
const seen = vi.hoisted(() => ({
  world: null as WorldStore | null,
  items: [] as Item[],
  menuClose: () => {},
  snacks: [] as Snack[],
  dirty: false,
  save: () => {},
  field: null as {
    value: string;
    errorText: string | null;
    onChangeText: (t: string) => void;
  } | null,
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => {
    if (!seen.world) throw new Error("no store");
    return seen.world.controller;
  },
  setLocalSession: () => {},
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: (s: Snack) => seen.snacks.push(s) }),
}));
vi.mock("../system/OverflowMenu", () => ({
  OverflowMenu: (p: { groups: Item[][]; onClose: () => void }) => {
    seen.items = p.groups.flat();
    seen.menuClose = p.onClose;
    return null;
  },
}));
vi.mock("../system/FormError", () => ({ FormError: () => null }));
vi.mock("../system/FormSheet", () => ({
  FormSheet: (p: {
    dirty: boolean;
    onClose: () => void;
    action: (close: () => void) => ReactNode;
    children: ReactNode;
  }) => {
    seen.dirty = p.dirty;
    return (
      <>
        {p.children}
        {p.action(p.onClose)}
      </>
    );
  },
  SheetButton: (p: { onPress: () => void }) => {
    seen.save = p.onPress;
    return null;
  },
}));
vi.mock("../system/TextField", () => ({
  TextField: (p: NonNullable<typeof seen.field>) => {
    seen.field = p;
    return null;
  },
}));

const { TagMenu } = await import("./TagMenu");

const tags = () => (seen.world as WorldStore).store.state.all("tag") as Tag[];
const press = (i: number) =>
  live(() => {
    const { onPress } = seen.items[i] as Item;
    seen.menuClose();
    onPress();
  });
const landed = () => live(() => new Promise((r) => setTimeout(r, 50)));
let tag: Tag;
const open = async () => {
  const onChanged = vi.fn();
  const onClose = vi.fn();
  const root = await mount(
    <TagMenu tag={tag} anchor={{}} onChanged={onChanged} onClose={onClose} />,
  );
  return { root, onChanged, onClose };
};

beforeEach(async () => {
  seen.world = await worldStore("2026-12-10" as never);
  seen.snacks = [];
  tag = tags()[0] as Tag;
});

it("renames, tells the screen, and takes it back", async () => {
  const { root, onChanged, onClose } = await open();
  expect(seen.items.map((i) => i.label)).toEqual([
    "Renommer l’étiquette",
    "Supprimer l’étiquette",
  ]);
  await press(0);
  expect(seen.field?.value).toBe("Anniversaire Léa");
  expect(seen.dirty).toBe(false);
  await live(() => seen.field?.onChangeText("  "));
  expect(seen.dirty).toBe(true);
  await live(() => seen.save());
  expect(seen.field?.errorText).toBe("Donne un nom à cette étiquette");
  await live(() => seen.field?.onChangeText("Travaux"));
  expect(seen.field?.errorText).toBeNull();
  await live(() => seen.save());
  await landed();
  expect(tags().map((t) => t.name)).toEqual(["Travaux"]);
  expect(onChanged).toHaveBeenLastCalledWith("Anniversaire Léa", "Travaux");
  expect(onClose).toHaveBeenCalled();
  expect(seen.snacks[0]?.message).toBe("Étiquette renommée");
  await live(() => seen.snacks[0]?.action?.onPress());
  await landed();
  expect(tags().map((t) => t.name)).toEqual(["Anniversaire Léa"]);
  expect(onChanged).toHaveBeenLastCalledWith("Travaux", "Anniversaire Léa");
  await root.unmount();
});

it("deletes at once, and Annuler brings it back", async () => {
  const { root, onChanged } = await open();
  expect(seen.items[1]?.danger).toBe(true);
  await press(1);
  await landed();
  expect(tags().some((t) => t.id === tag.id)).toBe(false);
  expect(onChanged).toHaveBeenLastCalledWith("Anniversaire Léa", null);
  expect(seen.snacks[0]?.message).toBe("Étiquette supprimée");
  await live(() => seen.snacks[0]?.action?.onPress());
  await landed();
  expect(tags().some((t) => t.id === tag.id)).toBe(true);
  await root.unmount();
});

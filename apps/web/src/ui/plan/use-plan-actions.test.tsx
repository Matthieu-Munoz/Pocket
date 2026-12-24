// The menus' writes against an open draft (patterns § Leaving unsaved
// changes) and the asks that stand in for an _Annuler_ that couldn't put
// everything back (patterns § Confirmations), on the example world. The hook
// is called in a static render: its writes run on an in-memory store.
import type { CommandInput, Id, IsoDate, Line } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { planScreenData } from "@/app/(app)/plan/plan-data";
import type { MenuItem } from "@/ui/system/menu";
import { commandResult } from "./local-data";
import { commandDone } from "./use-send";

const today = "2026-12-10" as IsoDate;
type SnackbarAction = { label: string; onAction: () => void };
const said: { message: string; action?: SnackbarAction }[] = [];
let store: TestStore;

vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({
    show: (message: string, action?: SnackbarAction) =>
      said.push({ message, action }),
  }),
}));
vi.mock("./local-data", async (original) => ({
  ...(await original<typeof import("./local-data")>()),
  useStoreWriter: () => ({
    run: async (command: CommandInput) => commandResult(store.run(command)),
    state: () => store.state,
  }),
}));

vi.mock("./use-send", async (original) => ({
  ...(await original<typeof import("./use-send")>()),
  useSend: () => async (command: CommandInput) =>
    commandDone(store.run(command)),
}));

const { usePlanActions } = await import("./use-plan-actions");

const line = (name: string): Line => {
  const found = store.all("line").find((l) => l.name === name);
  if (!found) throw new Error(`No line ${name}`);
  return found;
};
const amountsOf = (name: string) =>
  store
    .all("lineOverride")
    .filter((o) => o.lineId === line(name).id)
    .map((o) => [o.month, o.amount]);

type Context = Parameters<typeof usePlanActions>[0];
type Actions = ReturnType<typeof usePlanActions>;

function Screen(p: { context: Context; give: (actions: Actions) => void }) {
  p.give(usePlanActions(p.context));
  return null;
}

/** Plan with `open`'s editor up and typed in; `asked` holds what waits. */
function plan(open: string | null, { draft = open !== null } = {}) {
  const data = planScreenData(store.state, {
    today,
    params: open ? { line: line(open).id } : {},
  });
  const asked: (() => void)[] = [];
  const went: string[] = [];
  const context: Context = {
    ...data,
    selected: data.selection?.kind === "line" ? data.selection.line : null,
    rowIds: data.lines.map((l) => l.id),
    href: (extra) => `/plan?${new URLSearchParams(extra as never)}`,
    navigate: () => true,
    leaving: (work) => asked.push(work),
    go: (to) => went.push(to),
    dirty: { current: draft },
  };
  const rendered: Actions[] = [];
  renderToStaticMarkup(
    <Screen context={context} give={(a) => rendered.push(a)} />,
  );
  const [actions] = rendered;
  if (!actions) throw new Error("not rendered");
  const { lineMenu } = actions;
  const press = (name: string, label: string) => {
    const item = lineMenu(line(name), null)
      .flatMap((s) => s.items)
      .find((i: MenuItem) => i.label === label);
    if (!item?.onSelect) throw new Error(`No ${label} for ${name}`);
    item.onSelect();
  };
  return { actions, asked, went, press };
}

/** Lets the writes started by a press finish. */
const settle = () => new Promise((done) => setTimeout(done, 0));

beforeEach(() => {
  said.length = 0;
  store = new TestStore(exampleWorld, today);
});

describe("a write that restarts the open editor asks about its draft first", () => {
  it("Prendre sur une autre ligne, when the open line can give", () => {
    const { asked, press } = plan("Cadeaux");
    press("Carburant", "Prendre sur une autre ligne");
    expect(asked).toHaveLength(1);
  });

  it("a new line's draft stays when another line is archived or deleted", async () => {
    const { press, went } = plan(null, { draft: true });
    press("Carburant", "Archiver la ligne");
    await settle();
    expect(line("Carburant").archivedAt).not.toBeNull();
    expect(went).toEqual([]);
  });

  it("but not when the open line has no part in it", () => {
    const { asked, press } = plan("Loyer");
    press("Carburant", "Prendre sur une autre ligne");
    expect(asked).toHaveLength(0);
  });

  it("Monter and Descendre, on the open line or the one it passes", async () => {
    for (const open of ["Netflix", "Téléphone"]) {
      const before = line("Netflix").sortOrder;
      const { asked, press } = plan(open);
      press("Netflix", "Monter");
      await settle();
      expect(asked).toHaveLength(1);
      expect(line("Netflix").sortOrder).toBe(before);
    }
    const { asked, press } = plan("Loyer");
    const before = line("Netflix").sortOrder;
    press("Netflix", "Monter");
    await settle();
    expect(asked).toHaveLength(0);
    expect(line("Netflix").sortOrder).not.toBe(before);
  });

  it("Annuler after money moved, when the open line gave it", async () => {
    const { actions, asked } = plan("Cadeaux");
    const before = amountsOf("Cadeaux");
    await actions.takeFrom(line("Carburant"), {
      id: "01939a00-0000-7000-8000-0000000000ee" as Id,
      from: line("Cadeaux"),
      amount: 1000,
    });
    const moved = amountsOf("Cadeaux");
    expect(moved).not.toEqual(before);
    said[0]?.action?.onAction();
    await settle();
    expect(asked).toHaveLength(1);
    expect(amountsOf("Cadeaux")).toEqual(moved);
    asked[0]?.();
    await settle();
    expect(amountsOf("Cadeaux")).toEqual(before);
  });

  it("Annuler after Pas ce mois-ci, on the open line", async () => {
    const free = plan(null);
    const skippable = store.all("line").find((l) =>
      free.actions
        .lineMenu(l, null)
        .flatMap((s) => s.items)
        .some((i) => i.label === "Pas ce mois-ci"),
    );
    if (!skippable) throw new Error("nothing to skip");
    const { asked, press } = plan(skippable.name);
    press(skippable.name, "Pas ce mois-ci");
    asked.shift()?.();
    await settle();
    const skipped = amountsOf(skippable.name);
    said[0]?.action?.onAction();
    await settle();
    expect(asked).toHaveLength(1);
    expect(amountsOf(skippable.name)).toEqual(skipped);
  });

  it("Annuler after an archive or a delete keeps the draft open since", async () => {
    const { actions, went } = plan("Cadeaux");
    await actions.archiveLine(line("Netflix"));
    said[0]?.action?.onAction();
    await settle();
    expect(line("Netflix").archivedAt).toBeNull();
    expect(went).toEqual([]);
  });
});

describe("a group's menu", () => {
  const group = (name: string) => {
    const found = store.all("group").find((g) => g.name === name);
    if (!found) throw new Error(`No group ${name}`);
    return found;
  };

  it("adds a line in it, and says why it can't be deleted (PL-37, PL-62)", () => {
    const { actions } = plan(null);
    const items = actions.groupMenu(group("Abonnements"));
    expect(items.map((s) => s.items.map((i) => i.label))).toEqual([
      expect.arrayContaining(["Modifier le groupe", "Ajouter une ligne"]),
      ["Supprimer"],
    ]);
    items.at(-1)?.items[0]?.onSelect?.();
    expect(said).toEqual([
      { message: "Déplace ou supprime ses lignes d’abord.", action: undefined },
    ]);
    expect(group("Abonnements").archivedAt).toBeNull();
  });

  it("archives it with Annuler, unless a dialog asked (PL-60)", async () => {
    const { actions } = plan(null);
    await actions.archiveGroup(group("Abonnements"), true);
    expect(said).toEqual([]);
    store.run({ type: "group.unarchive", id: group("Abonnements").id });
    await actions.archiveGroup(group("Abonnements"), false);
    expect(line("Netflix").archivedAt).not.toBeNull();
    said[0]?.action?.onAction();
    await settle();
    expect(group("Abonnements").archivedAt).toBeNull();
    expect(line("Netflix").archivedAt).toBeNull();
  });
});

describe("Lignes archivées: each change has its Annuler, or asks first", () => {
  const archived = () => {
    store.run({ type: "line.archive", id: line("Netflix").id });
    return line("Netflix");
  };

  it("Désarchiver, then Annuler: archived again since the same day", async () => {
    const netflix = archived();
    await plan(null).actions.unarchiveLine(netflix);
    expect(line("Netflix").archivedAt).toBeNull();
    expect(said).toMatchObject([
      { message: "Ligne désarchivée", action: { label: "Annuler" } },
    ]);
    said[0]?.action?.onAction();
    await settle();
    expect(line("Netflix").archivedAt).toBe(netflix.archivedAt);
  });

  it("Désarchiver a group, then Annuler", async () => {
    const { groupId } = line("Netflix");
    const group = () => {
      const found = store.all("group").find((g) => g.id === groupId);
      if (!found) throw new Error("No group");
      return found;
    };
    store.run({ type: "group.archive", id: groupId });
    const before = group();
    await plan(null).actions.unarchiveGroup(before);
    expect(group().archivedAt).toBeNull();
    said[0]?.action?.onAction();
    await settle();
    expect(group().archivedAt).toBe(before.archivedAt);
    expect(line("Netflix").archivedAt).toBe(before.archivedAt);
  });

  it("its Annuler asks first while one of its lines is open and typed in", async () => {
    const { groupId } = line("Netflix");
    store.run({ type: "group.archive", id: groupId });
    const group = store.all("group").find((g) => g.id === groupId);
    if (!group) throw new Error("No group");
    const { actions, asked } = plan("Netflix");
    await actions.unarchiveGroup(group);
    said[0]?.action?.onAction();
    await settle();
    expect(asked).toHaveLength(1);
    expect(line("Netflix").archivedAt).toBeNull();
  });

  it("Supprimer asks when operations count for it, and offers nothing after", async () => {
    const netflix = archived();
    const { actions } = plan(null);
    await actions.askDelete(netflix, 2);
    expect(line("Netflix")).toEqual(netflix);
    expect(said).toEqual([]);
    await actions.deleteLine(netflix, false);
    expect(store.all("line").some((l) => l.id === netflix.id)).toBe(false);
    expect(said).toEqual([]);
  });

  it("Supprimer without any goes at once; Annuler keeps its day", async () => {
    const netflix = archived();
    await plan(null).actions.askDelete(netflix, 0);
    expect(store.all("line").some((l) => l.id === netflix.id)).toBe(false);
    said[0]?.action?.onAction();
    await settle();
    expect(line("Netflix").archivedAt).toBe(netflix.archivedAt);
  });

  it("a live line with no operation still goes at once, with Annuler", async () => {
    const { id } = line("Netflix");
    await plan(null).actions.askDelete(line("Netflix"), 0);
    expect(store.all("line").some((l) => l.id === id)).toBe(false);
    said[0]?.action?.onAction();
    await settle();
    expect(line("Netflix").archivedAt).toBeNull();
  });
});

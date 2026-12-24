// What a line's menu does, from its row on Plan and from its editor, over
// the phone's real store (PL-29, PL-30, PL-32 to PL-36; B7).
import type { Id, IsoDate, Line, MonthKey } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { type WorldStore, worldStore } from "../home/test-store";

type Item = { label: string; danger?: boolean; onPress: () => void };
const at = vi.hoisted(() => ({
  world: null as WorldStore | null,
  went: [] as unknown[],
  said: [] as { message: string; action?: { onPress: () => void } }[],
  felt: [] as string[],
  move: null as null | Record<string, unknown>,
  confirm: null as null | Record<string, unknown>,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  router: {
    push: (to: unknown) => at.went.push(to),
    navigate: (to: unknown) => at.went.push(to),
  },
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => at.world?.controller,
}));
vi.mock("@/data/today", async (real) => ({
  ...(await real<typeof import("@/data/today")>()),
  deviceToday: () => "2026-12-10",
}));
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => at.felt.push(kind),
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({
    show: (m: (typeof at.said)[number]) => at.said.push(m),
  }),
}));
vi.mock("../system/ConfirmDialog", () => ({
  ConfirmDialog: (p: Record<string, unknown>) => {
    at.confirm = p;
    return null;
  },
}));
vi.mock("../pocket/MoveSheet", () => ({
  MoveSheetHost: (p: Record<string, unknown>) => {
    at.move = p;
    return null;
  },
}));
vi.mock("./useOnline", () => ({ writeErrorMessage: String }));

const { useLineActions } = await import("./use-line-actions");
const { usePlanInput } = await import("./board-data");
const { usePocketData } = await import("./pocket-store");

const TODAY = "2026-12-10" as IsoDate;
const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;

let menu: ReturnType<typeof useLineActions>["menu"];
const waits: (() => void)[] = [];
function Host({ month, dirty }: { month: MonthKey; dirty?: boolean }) {
  const { data } = usePocketData(TODAY);
  const input = usePlanInput(data?.rules ?? [], TODAY, month);
  const actions = useLineActions({
    data,
    today: TODAY,
    month,
    input,
    unlessDirty: dirty ? (work) => void waits.push(work) : undefined,
  });
  menu = actions.menu;
  return actions.dialogs;
}

const state = () => {
  if (!at.world) throw new Error("no store");
  return at.world.store.state;
};
const line = (id: string) => state().get("line", id as Id) as Line;
const items = (id: string): Item[] => menu(line(id)).flatMap((s) => s.items);
const labels = (id: string) => items(id).map((i) => i.label);
const press = (id: string, label: string) =>
  live(() => {
    const item = items(id).find((i) => i.label === label);
    if (!item) throw new Error(`no ${label}`);
    item.onPress();
  });
const said = (n = 1) =>
  live(() => vi.waitFor(() => expect(at.said).toHaveLength(n)));
const answer = (which: "onClose" | "onConfirm") =>
  live(() => (at.confirm as null | Record<string, () => void>)?.[which]?.());
const undo = () => live(() => at.said.at(-1)?.action?.onPress());

beforeEach(async () => {
  at.world = await worldStore(TODAY);
  at.went = [];
  at.said = [];
  at.felt = [];
  at.move = at.confirm = null;
  waits.length = 0;
});

it("a spending line of the current month has every action, the delete last", async () => {
  const root = await mount(<Host month={DEC} />);
  expect(labels(X.lines.sorties)).toEqual(
    expect.arrayContaining([
      "Voir les opérations",
      "Ajouter une dépense",
      "Prendre sur une autre ligne",
      "Renommer",
      "Dupliquer",
      "Archiver la ligne",
      "Supprimer la ligne",
    ]),
  );
  expect(items(X.lines.sorties).at(-1)).toMatchObject({
    label: "Supprimer la ligne",
    danger: true,
  });
  await press(X.lines.sorties, "Voir les opérations");
  await press(X.lines.sorties, "Ajouter une dépense");
  await press(X.lines.sorties, "Renommer");
  await press(X.lines.sorties, "Dupliquer");
  const id = X.lines.sorties;
  expect(at.went).toEqual([
    { pathname: "/line/[id]", params: { id, month: DEC } },
    { pathname: "/add", params: { line: id } },
    { pathname: "/plan/line/[id]", params: { id, rename: "1" } },
    {
      pathname: "/plan/line/[id]",
      params: { id: "new", from: id, group: line(id).groupId, month: DEC },
    },
  ]);
  await root.unmount();
});

it("Add is offered in the current month alone", async () => {
  const root = await mount(<Host month={JAN} />);
  expect(labels(X.lines.sorties)).not.toContain("Ajouter une dépense");
  await root.unmount();
});

it("_Pas ce mois-ci_ plans nothing for the month, and Annuler plans it again", async () => {
  const root = await mount(<Host month={JAN} />);
  const own = () =>
    state()
      .all("lineOverride")
      .filter((o) => o.lineId === X.lines.loyer && o.month === JAN)
      .map((o) => o.amount as number);
  await press(X.lines.loyer, "Pas ce mois-ci");
  await said();
  expect(own()).toEqual([0]);
  expect(at.said[0]?.message).toMatch(/pas ce mois-ci/);
  expect(labels(X.lines.loyer)).not.toContain("Pas ce mois-ci");
  await undo();
  await live(() => vi.waitFor(() => expect(own()).toEqual([])));
  await root.unmount();
});

it("a purchase with no date moves to January or skips the month, until it is made", async () => {
  const made = await at.world?.store.run<"line.create">({
    type: "line.create",
    body: {
      groupId: X.groups.courses,
      name: "Barbier",
      kind: "spending",
      amount: 2500,
      frequency: "once",
      anchorMonth: DEC,
      startMonth: DEC,
      undated: true,
    },
  });
  if (!made || "error" in made) throw new Error("not made");
  const { id } = made.result;
  const root = await mount(<Host month={DEC} />);
  const l = labels(id);
  expect(l.indexOf("Pas ce mois-ci")).toBe(
    l.indexOf("Déplacer en janvier") + 1,
  );
  await press(id, "Pas ce mois-ci");
  await said();
  expect(at.said[0]?.message).toBe("Retiré de ce mois-ci");
  await undo();
  await live(() =>
    vi.waitFor(() => expect(labels(id)).toContain("Déplacer en janvier")),
  );
  await press(id, "Déplacer en janvier");
  await said(2);
  expect(at.said[1]?.message).toBe("Déplacé en janvier");
  expect(line(id).startMonth).toBe(JAN);
  await undo();
  await live(() => vi.waitFor(() => expect(line(id).startMonth).toBe(DEC)));
  expect(labels(X.lines.sorties).join()).not.toContain("Déplacer en");
  await root.unmount();
});

it("asks first when the line's editor has changes", async () => {
  const root = await mount(<Host month={JAN} dirty />);
  await press(X.lines.loyer, "Pas ce mois-ci");
  expect(waits).toHaveLength(1);
  expect(at.said).toEqual([]);
  await live(() => waits[0]?.());
  await said();
  await root.unmount();
});

it("asks first before archiving or deleting it with changes", async () => {
  const root = await mount(<Host month={DEC} dirty />);
  const id = X.lines.sorties;
  await press(id, "Archiver la ligne");
  await press(id, "Supprimer la ligne");
  expect(waits).toHaveLength(2);
  expect(at.confirm).toBeNull();
  expect(line(id).archivedAt).toBeNull();
  // Given up: the delete still asks its own question.
  await live(() => waits[1]?.());
  expect(at.confirm).toBeTruthy();
  await answer("onClose");
  await live(() => waits[0]?.());
  await said();
  expect(line(id).archivedAt).not.toBeNull();
  await root.unmount();
});

it("_Prendre sur une autre ligne_ opens the move sheet with what is missing", async () => {
  const root = await mount(<Host month={DEC} />);
  await press(X.lines.sorties, "Prendre sur une autre ligne");
  expect(at.move).toMatchObject({
    month: DEC,
    target: { lineId: X.lines.sorties, amount: 2000 },
  });
  const onMove = at.move?.onMove as undefined | ((m: unknown) => Promise<void>);
  await live(() =>
    onMove?.({
      id: "01939a00-0000-7000-8000-00000000beef",
      fromLineId: X.lines.cadeaux,
      amount: 2000,
    }),
  );
  await said();
  expect(at.said[0]?.message).toContain("pris sur Cadeaux pour Sorties");
  await root.unmount();
});

it("_Monter_ and _Descendre_ move one drawn row, each left out at its edge", async () => {
  const { groupId } = line(X.lines.loyer);
  const root = await mount(<Host month={JAN} />);
  const drawn = () =>
    state()
      .all("line")
      .filter((l) => l.groupId === groupId && l.kind === "bill")
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((l) => l.id as string);
  const before = drawn();
  const [first] = before as [string];
  expect(before.length).toBeGreaterThan(1);
  expect(labels(first)).toContain("Descendre");
  expect(labels(first)).not.toContain("Monter");
  await press(first, "Descendre");
  await live(() => vi.waitFor(() => expect(drawn()[0]).not.toBe(first)));
  expect(labels(first)).toContain("Monter");
  await root.unmount();
});

it("an archived line offers _Désarchiver_, never _Archiver_ (B7)", async () => {
  const root = await mount(<Host month={DEC} />);
  const id = X.lines.sorties;
  await press(id, "Archiver la ligne");
  await said();
  expect(at.said[0]?.message).toBe("Ligne archivée");
  const { archivedAt } = line(id);
  expect(archivedAt).not.toBeNull();
  at.world?.wait();
  expect(labels(id)).not.toContain("Archiver la ligne");
  await press(id, "Désarchiver");
  await said(2);
  expect(at.said[1]?.message).toBe("Ligne désarchivée");
  expect(line(id).archivedAt).toBeNull();
  await undo();
  await live(() =>
    vi.waitFor(() => expect(line(id).archivedAt).toBe(archivedAt)),
  );
  await root.unmount();
});

it("_Supprimer_ asks with operations, _Archiver_ only for a line that isn't archived", async () => {
  const root = await mount(<Host month={DEC} />);
  const id = X.lines.sorties;
  await press(id, "Supprimer la ligne");
  expect(at.confirm?.alternative).toBeTruthy();
  await answer("onClose");
  await press(id, "Archiver la ligne");
  await said();
  at.confirm = null;
  await press(id, "Supprimer la ligne");
  expect(at.confirm).toMatchObject({ alternative: undefined });
  await answer("onConfirm");
  await live(() => vi.waitFor(() => expect(line(id)).toBeNull()));
  // Asked: felt, and no Annuler.
  expect(at.said).toHaveLength(1);
  expect(at.felt).toEqual(["confirm"]);
  await root.unmount();
});

it("without operations, the line goes with Annuler, which brings its months back", async () => {
  const root = await mount(<Host month={JAN} />);
  const id = (
    state()
      .all("line")
      .find(
        (l) =>
          !state()
            .all("transaction")
            .some((t) => t.lineId === l.id),
      ) as Line
  ).id;
  const before = line(id).name;
  await press(id, "Supprimer la ligne");
  await said();
  expect(line(id)).toBeNull();
  expect(at.said[0]?.message).toBe("Ligne supprimée");
  await undo();
  await live(() => vi.waitFor(() => expect(line(id)?.name).toBe(before)));
  await root.unmount();
});

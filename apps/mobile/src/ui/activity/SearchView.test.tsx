// Search's own rules, over the example world's store: Back puts the pocket's
// filter away before the search (LG-40), a day is searched as words are
// (LG-50), a tag it names has its menu (LG-69), and the history of one line
// leads its rows' menus elsewhere.
import type { Id, IsoDate, Tag } from "@pocket/shared";
import { type ReactNode, useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { ids } from "@/data/test-fixtures";
import { live, mount } from "@/test/live-render";
import { changeDiscovery, readDiscovery } from "../discover/device-record";
import { localDataOf } from "../home/local-data";
import { type WorldStore, worldStore } from "../home/test-store";
import { type ActivityFilters, NO_FILTERS } from "./filters";

type Tagged = {
  tag: Tag;
  onChanged: (was: string, name: string | null) => void;
};
const seen = vi.hoisted(() => ({
  world: null as WorldStore | null,
  back: () => {},
  pocket: null as {
    filter: string | null;
    onFilter: (f: string | null) => void;
  } | null,
  list: null as { hide?: string; years?: unknown } | null,
  rows: [] as string[],
  buttons: new Map<string, () => void>(),
  tagMenu: null as unknown,
  choices: [] as { items: { id: string }[]; menu?: unknown }[],
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => {
    if (!seen.world) throw new Error("no store");
    return seen.world.controller;
  },
  setLocalSession: () => {},
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("react-native", async () => ({
  ...(await import("@/test/native-host")).reactNative,
  Keyboard: { dismiss() {} },
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
const pass = (p: { children?: ReactNode }) => p.children ?? null;
vi.mock("../system/Arrive", () => ({ Arrive: pass }));
vi.mock("../system/RowMotion", () => ({ RowMotion: pass }));
vi.mock("../system/Fade", () => ({
  Fade: (p: { shown: boolean; children?: ReactNode }) =>
    p.shown ? p.children : null,
}));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/IconButton", () => ({
  IconButton: (p: { label: string; onPress: () => void }) => {
    seen.buttons.set(p.label, p.onPress);
    return null;
  },
}));
vi.mock("../system/SearchField", () => ({ SearchField: () => null }));
vi.mock("../system/StoreGate", () => ({ StoreFailed: () => null }));
vi.mock("../system/Screen", () => ({ ScreenScrollView: pass }));
vi.mock("../system/list-fade", () => ({
  useListFade: (p: { scope: string; items: unknown[] }) => ({
    ...p,
    cover: null,
  }),
}));
vi.mock("./list-motion", () => ({
  useMovingRows: (_: string, rows: unknown[]) => ({ rows, headers: [] }),
}));
vi.mock("../pocket/EmptyState", () => ({ EmptyState: () => null }));
vi.mock("./ActivityPocketView", () => ({
  ActivityPocketView: (p: NonNullable<typeof seen.pocket>) => {
    seen.pocket = p;
    return null;
  },
}));
vi.mock("./ActivityChoices", () => ({
  lineItems: () => [],
  Choices: (p: (typeof seen.choices)[number]) => {
    seen.choices.push(p);
    return null;
  },
}));
vi.mock("./TagMenu", () => ({
  TagMenu: (p: Tagged) => {
    seen.tagMenu = p;
    return null;
  },
}));
vi.mock("./list-items", () => ({
  pushMonths: (
    _items: unknown,
    _headers: unknown,
    page: { days: { transactions: { id: string }[] }[] }[],
    options: NonNullable<typeof seen.list>,
  ) => {
    seen.list = options;
    seen.rows = page.flatMap((m) =>
      m.days.flatMap((d) => d.transactions.map((t) => t.id)),
    );
  },
}));
vi.mock("./ReturnTint", () => ({ useActivityReturn: () => null }));
vi.mock("./useDelete", () => ({ useDelete: () => () => {} }));
vi.mock("./back", () => ({
  useSearchBack: (back: () => void) => {
    seen.back = back;
  },
}));

const { SearchView } = await import("./SearchView");

const TODAY = "2026-12-10" as IsoDate;
const state = () => (seen.world as WorldStore).store.state;
const onFilters = vi.fn();
const onClose = vi.fn();
const search = (filters: Partial<ActivityFilters>) =>
  mount(
    <SearchView
      data={localDataOf(state(), TODAY, `${TODAY}T12:00:00.000Z`)}
      today={TODAY}
      filters={{ ...NO_FILTERS, ...filters }}
      onFilters={onFilters}
      onClose={onClose}
    />,
  );

/** The search in a screen that keeps its filters, as Activité does. */
const searches: string[] = [];
function Host() {
  const [filters, set] = useState({
    ...NO_FILTERS,
    query: "Anniversaire Léa",
  });
  return (
    <SearchView
      data={localDataOf(state(), TODAY, `${TODAY}T12:00:00.000Z`)}
      today={TODAY}
      filters={filters}
      onFilters={(next) => {
        searches.push(next.query);
        set(next);
      }}
      onClose={onClose}
    />
  );
}

beforeEach(async () => {
  seen.world = await worldStore(TODAY);
  seen.buttons.clear();
  seen.choices = [];
  seen.rows = [];
  seen.list = null;
  seen.tagMenu = null;
  onFilters.mockClear();
  onClose.mockClear();
});

it("Back clears the pocket's filter, then closes the search", async () => {
  const root = await search({ query: "courses" });
  await live(() => seen.pocket?.onFilter(ids.lines.courses));
  expect(seen.pocket?.filter).toBe(ids.lines.courses);
  await live(() => seen.back());
  expect(seen.pocket?.filter).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  await live(() => seen.back());
  expect(onClose).toHaveBeenCalledOnce();
  await root.unmount();
});

it("a day finds that day's operations", async () => {
  const day = state()
    .all("transaction")
    .filter((t) => !t.deletedAt && !t.beforePocket && t.date === "2026-12-08")
    .map((t) => t.id);
  expect(day.length).toBeGreaterThan(0);
  const root = await search({ query: "8 décembre" });
  expect([...seen.rows].sort()).toEqual([...day].sort());
  await root.unmount();
});

it("a search that names a tag has the tag's menu; its rename follows into it", async () => {
  const root = await search({ query: "anniversaire lea" });
  await live(() => seen.buttons.get("Plus d’actions")?.());
  const { tag, onChanged } = seen.tagMenu as Tagged;
  expect(tag.name).toBe("Anniversaire Léa");
  await live(() => onChanged(tag.name, "Fête"));
  expect(onFilters.mock.calls.at(-1)?.[0]).toMatchObject({ query: "Fête" });
  await root.unmount();
  seen.buttons.clear();
  const other = await search({ query: "courses" });
  expect(seen.buttons.has("Plus d’actions")).toBe(false);
  await other.unmount();
});

it("a rename undone brings the search back to the tag's name, but never a search left since", async () => {
  searches.length = 0;
  const root = await mount(<Host />);
  await live(() => seen.buttons.get("Plus d’actions")?.());
  const { onChanged } = seen.tagMenu as Tagged;
  await live(() => onChanged("Anniversaire Léa", "Travaux"));
  await live(() => onChanged("Travaux", "Anniversaire Léa"));
  expect(searches).toEqual(["Travaux", "Anniversaire Léa"]);
  await live(() => onChanged("Anniversaire Léa", "Travaux"));
  await root.unmount();
  onChanged("Travaux", "Anniversaire Léa");
  expect(searches.at(-1)).toBe("Travaux");
});

it("the tags among the ideas open it held; the lines and accounts don't", async () => {
  const root = await search({});
  expect(seen.choices.map((c) => Boolean(c.menu))).toEqual([true, false]);
  await root.unmount();
});

it("one line's history: its rows' menus don't lead back to it", async () => {
  const root = await search({ lines: [ids.lines.courses as Id] });
  expect(seen.list?.hide).toBe(ids.lines.courses);
  await root.unmount();
});

it("a search made is kept as tried, an empty one isn't", async () => {
  changeDiscovery((r) => ({ ...r, tried: [] }));
  const empty = await search({});
  expect(readDiscovery().tried).toEqual([]);
  await empty.unmount();
  const root = await search({ query: "Courses" });
  expect(readDiscovery().tried).toEqual(["search"]);
  await root.unmount();
});

// The icon move (D16.36) on the example world as it was before the finish
// round: Prêts on the dollar icon, a pot on the retired grocery icon, the four
// locked lines without an icon of their own. It moves what is old, keeps what
// a person chose, and writes nothing the second time.
import { beforeEach, describe, expect, it } from "vitest";
import type { Line } from "../domain/lines";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { lineIcon } from "../ui/group-icons";
import { TestStore } from "../views/testing";
import { ICONS_SHIPPED_AT } from "./icons";

const TODAY = "2026-12-21" as IsoDate;
const L = X.lines;
const BEFORE = "2026-12-01T07:00:00.000Z";
const AFTER = "2026-12-19T09:00:00.000Z";

let s: TestStore;

/** The world before the round: what a budget made then still holds. */
function oldWorld() {
  const store = new TestStore(exampleWorld, TODAY);
  const prets = store.get("group", X.groups.prets);
  if (!prets) throw new Error("no Prêts");
  store.put("group", { ...prets, icon: "request_quote", updatedAt: BEFORE });
  for (const id of [
    L.coiffeur,
    L.titresRestaurant,
    L.pretAuto,
    L.pretEtudiant,
  ]) {
    const line = store.get("line", id);
    if (!line) throw new Error(`no line ${id}`);
    store.put("line", { ...line, icon: null, updatedAt: BEFORE });
  }
  const pot = store.all("pot")[0];
  if (!pot) throw new Error("no pot");
  store.put("pot", { ...pot, icon: "local_grocery_store", updatedAt: BEFORE });
  return store;
}

const shown = (id: Id) => {
  const line = s.get("line", id) as Line;
  const group = s.get("group", line.groupId);
  if (!group) throw new Error("no group");
  return lineIcon(line, group, s.all("pot"));
};

beforeEach(() => {
  s = oldWorld();
});

describe("icons.move", () => {
  it("gives an old budget the new icons, and only those", () => {
    const before = new Map(
      [...s.records.values()].map((r) => [`${r.kind}:${r.id}`, r.hlc]),
    );
    expect(s.ok({ type: "icons.move" })).toEqual({ moved: 6 });
    expect(s.get("group", X.groups.prets)?.icon).toBe("account_balance");
    expect(s.all("pot")[0]?.icon).toBe("shopping_basket");
    expect(shown(L.coiffeur)).toBe("content_cut");
    expect(shown(L.titresRestaurant)).toBe("restaurant");
    expect(shown(L.pretAuto)).toBe("directions_car");
    expect(shown(L.pretEtudiant)).toBe("school");
    // Nothing else is written.
    const changed = [...s.records.values()]
      .filter((r) => before.get(`${r.kind}:${r.id}`) !== r.hlc)
      .map((r) => `${r.kind}:${r.id}`)
      .sort();
    expect(changed).toEqual(
      [
        `group:${X.groups.prets}`,
        `pot:${s.all("pot")[0]?.id}`,
        `line:${L.coiffeur}`,
        `line:${L.titresRestaurant}`,
        `line:${L.pretAuto}`,
        `line:${L.pretEtudiant}`,
      ].sort(),
    );
  });

  it("writes nothing the second time, on this device or another", () => {
    s.ok({ type: "icons.move" });
    expect(s.ok({ type: "icons.move" })).toEqual({ moved: 0 });
    // Another device with the moved rows: nothing left either.
    const other = new TestStore(null, TODAY);
    for (const [k, r] of s.records) other.records.set(k, r);
    expect(other.ok({ type: "icons.move" })).toEqual({ moved: 0 });
  });

  it("keeps a line saved since the new icons shipped, as the person left it", () => {
    const line = s.get("line", L.coiffeur) as Line;
    s.put("line", { ...line, updatedAt: AFTER });
    s.ok({ type: "icons.move" });
    expect(s.get("line", L.coiffeur)?.icon).toBeNull();
    expect(Date.parse(AFTER)).toBeGreaterThan(Date.parse(ICONS_SHIPPED_AT));
  });

  it("never replaces an icon a person picked, unless it is retired", () => {
    const line = s.get("line", L.coiffeur) as Line;
    s.put("line", { ...line, icon: "spa" });
    const loan = s.get("line", L.pretAuto) as Line;
    s.put("line", { ...loan, icon: "request_quote" });
    s.ok({ type: "icons.move" });
    expect(s.get("line", L.coiffeur)?.icon).toBe("spa");
    expect(s.get("line", L.pretAuto)?.icon).toBe("account_balance");
  });

  it("leaves a line whose group already shows the lock's icon, and other names", () => {
    const sante = s.get("group", X.groups.sante);
    if (!sante) throw new Error("no Santé");
    s.put("group", { ...sante, icon: "content_cut" });
    const sorties = s.get("line", L.sorties) as Line;
    s.put("line", { ...sorties, icon: null, updatedAt: BEFORE });
    s.ok({ type: "icons.move" });
    expect(s.get("line", L.coiffeur)?.icon).toBeNull();
    expect(s.get("line", L.sorties)?.icon).toBeNull();
  });

  it("matches a name whatever its case and spaces", () => {
    const line = s.get("line", L.coiffeur) as Line;
    s.put("line", { ...line, name: "  COIFFEUR " });
    s.ok({ type: "icons.move" });
    expect(s.get("line", L.coiffeur)?.icon).toBe("content_cut");
  });
});

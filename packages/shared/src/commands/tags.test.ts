// tag.rename, tag.delete and their undo.
import { beforeEach, describe, expect, it } from "vitest";
import { ERROR_MESSAGES } from "../api/errors";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { idFor } from "../local/ids";
import { homeBundle } from "../views/home";
import { storedTransactionsOf } from "../views/rows";
import { listTagsOf } from "../views/services";
import { TestStore, txRow } from "../views/testing";
import { activityEditBody } from "./activity-edits";

const TODAY = "2026-12-10" as IsoDate;
const nf = { error: "not_found", message: ERROR_MESSAGES.not_found };
const op = (n: number) =>
  `0193a5b2-7c00-7000-8000-00000000f${n.toString(16).padStart(3, "0")}` as Id;

let s: TestStore;
let vacances: Id;
let travail: Id;
beforeEach(() => {
  s = new TestStore(exampleWorld, TODAY);
  const add = (id: Id, tags: string[], date = "2026-12-05") =>
    s.ok({
      type: "transaction.upsert",
      id,
      body: {
        type: "expense",
        amount: 1000,
        date: date as IsoDate,
        accountId: X.accounts.compteCourant,
        name: "Achat",
        tags,
      },
    });
  add(op(1), ["Vacances", "Travail"]);
  add(op(2), ["Vacances"], "2026-11-20");
  add(op(3), ["Travail", "Vacances"]);
  add(op(4), ["Travail"]);
  s.ok({ type: "transaction.delete", id: op(3) });
  vacances = idFor("tag", ["Vacances"]);
  travail = idFor("tag", ["Travail"]);
});

const names = () => listTagsOf(s.state).map((t) => t.name);
const tagsOf = (id: Id) => s.state.record("transaction", id)?.data?.tags;
/** Everything the store holds but clocks and edit times. */
const held = () =>
  Object.fromEntries(
    (["tag", "transaction"] as const).flatMap((kind) =>
      s.state.all(kind).map((row) => [row.id, { ...row, updatedAt: "" }]),
    ),
  );

describe("tag.rename", () => {
  it("moves every operation, deleted ones too, to the new name; undo puts all back", () => {
    const before = held();
    const { tag, merged, undo } = s.ok({
      type: "tag.rename",
      id: vacances,
      body: { name: "Vacances 2026" },
    });
    const id = idFor("tag", ["Vacances 2026"]);
    expect(tag).toMatchObject({ id, name: "Vacances 2026" });
    expect(merged).toBe(false);
    expect(names()).toContain("Vacances 2026");
    expect(names()).not.toContain("Vacances");
    expect(tagsOf(op(1))).toEqual([id, travail]);
    expect(tagsOf(op(2))).toEqual([id]);
    expect(tagsOf(op(3))).toEqual([travail, id]);
    expect(tagsOf(op(4))).toEqual([travail]);
    // A deleted operation stays deleted.
    expect(s.get("transaction", op(3))).toBeNull();
    if (!undo) throw new Error("no undo");
    s.ok({ type: "tag.undo", ...undo });
    expect(held()).toEqual(before);
    expect(tagsOf(op(3))).toEqual([travail, vacances]);
  });

  it("the old name typed again is a new tag: the renamed one keeps its name", () => {
    s.ok({
      type: "tag.rename",
      id: vacances,
      body: { name: "Vacances 2026" },
    });
    s.ok({
      type: "transaction.upsert",
      id: op(5),
      body: {
        type: "expense",
        amount: 500,
        date: TODAY,
        accountId: X.accounts.compteCourant,
        tags: ["Vacances"],
      },
    });
    expect(names()).toEqual(
      expect.arrayContaining(["Vacances", "Vacances 2026"]),
    );
    expect(tagsOf(op(2))).toEqual([idFor("tag", ["Vacances 2026"])]);
  });

  it("a name that exists merges into it, once per operation", () => {
    const before = held();
    const { tag, merged, undo } = s.ok({
      type: "tag.rename",
      id: vacances,
      body: { name: "travail" },
    });
    // The tag kept is spelled as it was.
    expect(tag).toMatchObject({ id: travail, name: "Travail" });
    expect(merged).toBe(true);
    expect(tagsOf(op(1))).toEqual([travail]);
    expect(tagsOf(op(2))).toEqual([travail]);
    expect(tagsOf(op(4))).toEqual([travail]);
    if (!undo) throw new Error("no undo");
    s.ok({ type: "tag.undo", ...undo });
    expect(held()).toEqual(before);
  });

  it("only its case changes: the tag alone is written", () => {
    const out = s.run({
      type: "tag.rename",
      id: vacances,
      body: { name: "VACANCES" },
    });
    if ("error" in out) throw new Error(out.message);
    expect(out.writes.map((w) => [w.kind, w.id])).toEqual([["tag", vacances]]);
    expect(out.result).toMatchObject({ merged: false });
    expect(s.get("tag", vacances)?.name).toBe("VACANCES");
    if (!out.result.undo) throw new Error("no undo");
    s.ok({ type: "tag.undo", ...out.result.undo });
    expect(s.get("tag", vacances)?.name).toBe("Vacances");
  });

  it("the same name writes nothing; an empty or unknown one is refused", () => {
    expect(
      s.run({ type: "tag.rename", id: vacances, body: { name: " Vacances " } }),
    ).toMatchObject({ writes: [], result: { undo: null } });
    expect(
      s.run({ type: "tag.rename", id: vacances, body: { name: " " } }),
    ).toMatchObject({ error: "invalid" });
    expect(
      s.run({ type: "tag.rename", id: op(9), body: { name: "X" } }),
    ).toEqual(nf);
  });

  it("undo keeps the new tag when another operation took it since", () => {
    const { undo } = s.ok({
      type: "tag.rename",
      id: vacances,
      body: { name: "Mer" },
    });
    const mer = idFor("tag", ["Mer"]);
    s.put(
      "transaction",
      txRow({ id: op(6), accountId: X.accounts.compteCourant, tags: [mer] }),
    );
    if (!undo) throw new Error("no undo");
    s.ok({ type: "tag.undo", ...undo });
    expect(names()).toEqual(expect.arrayContaining(["Mer", "Vacances"]));
    expect(tagsOf(op(6))).toEqual([mer]);
  });
});

describe("tag.delete", () => {
  it("takes the tag off every operation; undo puts it back in its place", () => {
    const before = held();
    const { undo } = s.ok({ type: "tag.delete", id: vacances });
    expect(names()).not.toContain("Vacances");
    expect(tagsOf(op(1))).toEqual([travail]);
    expect(tagsOf(op(2))).toEqual([]);
    expect(tagsOf(op(3))).toEqual([travail]);
    s.ok({ type: "tag.undo", ...undo });
    expect(held()).toEqual(before);
    expect(s.run({ type: "tag.delete", id: op(9) })).toEqual(nf);
  });

  it("the name made again starts empty", () => {
    s.ok({ type: "tag.delete", id: vacances });
    s.ok({
      type: "transaction.upsert",
      id: op(5),
      body: {
        type: "expense",
        amount: 500,
        date: TODAY,
        accountId: X.accounts.compteCourant,
        tags: ["Vacances"],
      },
    });
    expect(tagsOf(op(5))).toEqual([vacances]);
    expect(tagsOf(op(2))).toEqual([]);
  });

  it("undo keeps an edit made since, and skips an operation purged since", () => {
    const { undo } = s.ok({ type: "tag.delete", id: vacances });
    const row = s.get("transaction", op(1));
    s.put("transaction", { ...row, amount: 4200, tags: [] });
    s.apply([{ kind: "transaction", id: op(2), data: null, purge: true }]);
    s.ok({ type: "tag.undo", ...undo });
    expect(s.get("transaction", op(1))).toMatchObject({
      amount: 4200,
      tags: [vacances],
    });
    expect(s.state.record("transaction", op(2))?.data).toBeNull();
  });

  it("changes no figure, and logs no change in a closed month", () => {
    const figures = () => {
      const b = homeBundle(s.state, { today: TODAY });
      return JSON.stringify(b, (key, value) =>
        key === "tags" || key === "updatedAt" ? undefined : value,
      );
    };
    const before = figures();
    const edits = s.all("closedMonthEdit").length;
    s.ok({ type: "tag.delete", id: vacances });
    expect(figures()).toBe(before);
    expect(s.all("closedMonthEdit")).toHaveLength(edits);
  });
});

describe("an operation another device saved with the tag, merged after it went", () => {
  it.each([
    ["deleted", () => s.ok({ type: "tag.delete", id: vacances })],
    [
      "renamed",
      () => s.ok({ type: "tag.rename", id: vacances, body: { name: "Léa" } }),
    ],
  ])("%s: it reads without the tag everywhere and stays editable", (_, go) => {
    const row = s.get("transaction", op(1));
    if (!row) throw new Error("no operation");
    go();
    s.put("transaction", row);
    expect(tagsOf(op(1))).toContain(vacances);
    // What the screen opened, then what the command checks it against.
    const shown = storedTransactionsOf(s.state).find((t) => t.id === op(1));
    if (!shown) throw new Error("no operation");
    expect(shown.tags).toEqual(["Travail"]);
    const { transaction } = s.ok({
      type: "transaction.activity",
      transaction: shown,
      action: {
        kind: "edit",
        body: { ...activityEditBody(shown), description: "Corrigé" },
      },
    });
    expect(transaction).toMatchObject({
      description: "Corrigé",
      tags: ["Travail"],
    });
    expect(tagsOf(op(1))).toEqual([travail]);
  });
});

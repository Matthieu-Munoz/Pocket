// A phone updated after the owner round still holds a bootstrap and queued
// operations written before it, with no `weekDay`, `name` or `emoji`. Both
// must load: a cache that doesn't parse is dropped, so the phone would open
// blank offline until its next bootstrap (Phase 4 Wave K lesson).
import { bootstrapResponseSchema, newId, syncOpSchema } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { bootstrapFixture, upsertBody } from "./test-fixtures";

describe("data from before the owner round", () => {
  it("a cached bootstrap with no day on its lines and no names on its transactions parses", () => {
    const b = bootstrapFixture();
    const old = {
      ...b,
      lines: b.lines.map(({ weekDay: _, ...l }) => l),
      transactions: b.transactions.map(({ name: _n, emoji: _e, ...t }) => t),
    };
    const parsed = bootstrapResponseSchema.parse(old);
    expect(parsed.lines.every((l) => l.weekDay === null)).toBe(true);
    expect(
      parsed.transactions.every((t) => t.name === null && t.emoji === null),
    ).toBe(true);
  });

  it("a queued tx.upsert whose body has no name or emoji parses, both null", () => {
    const { name: _n, emoji: _e, ...body } = upsertBody();
    const op = syncOpSchema.parse({
      opId: newId(),
      kind: "tx.upsert",
      id: newId(),
      body,
    });
    expect(op.kind === "tx.upsert" && [op.body.name, op.body.emoji]).toEqual([
      null,
      null,
    ]);
  });
});

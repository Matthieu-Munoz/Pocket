import type { Id, LocalRecord } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { withUnsent } from "./export-asides";

const D = "01939a00-0000-7000-8000-00000000a001";
const tag = (id: string, name: string, ms: number): LocalRecord =>
  ({
    kind: "tag",
    id: id as Id,
    v: 1,
    hlc: `${ms}-0000-${D}`,
    deletedAt: null,
    data: { id, name },
  }) as unknown as LocalRecord;

describe("the sign-out's plain export with a stopped aside's changes", () => {
  it("the budget's records, each replaced by an unsent version only when that one is newer; the aside's new records added", () => {
    const a = "0193a5b2-7c00-7000-8000-000000000101";
    const b = "0193a5b2-7c00-7000-8000-000000000102";
    const c = "0193a5b2-7c00-7000-8000-000000000103";
    const merged = withUnsent(
      [tag(a, "Courses", 2_000), tag(b, "Sorties", 2_000)],
      [
        tag(a, "Courses (vieux)", 1_000),
        tag(b, "Sorties ici", 3_000),
        tag(c, "Cadeaux", 1_500),
      ],
    );
    expect(merged.map((r) => (r.data as { name: string }).name).sort()).toEqual(
      ["Cadeaux", "Courses", "Sorties ici"],
    );
  });

  it("no unsent change: the budget as it is", () => {
    const records = [tag("0193a5b2-7c00-7000-8000-000000000101", "Courses", 1)];
    expect(withUnsent(records, [])).toEqual(records);
  });
});

import type { Id } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { NEW_LABELS, NEW_OPTION, pickOrCreate, withNew } from "./creations";

describe("the option that makes another (patterns § Pickers)", () => {
  const options = [{ value: "a", label: "Logement" }];

  it("comes last, and only where the host can open the editor", () => {
    expect(withNew(options, NEW_LABELS.group, undefined)).toEqual(options);
    expect(withNew(options, NEW_LABELS.group, () => {})).toEqual([
      ...options,
      { value: NEW_OPTION, label: "Nouveau groupe" },
    ]);
  });

  it("chooses an option at once, and the new one only once it is made", () => {
    const choose = vi.fn();
    const made: ((id: Id) => void)[] = [];
    const create = (then: (id: Id) => void) => void made.push(then);
    pickOrCreate("a", create, choose);
    expect(choose).toHaveBeenLastCalledWith("a");
    pickOrCreate(NEW_OPTION, create, choose);
    expect(choose).toHaveBeenCalledTimes(1);
    made[0]?.("b" as Id);
    expect(choose).toHaveBeenLastCalledWith("b");
  });
});

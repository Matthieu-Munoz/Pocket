import { describe, it } from "vitest";

describe("mergeRecord", () => {
  it.todo("S1: the higher clock wins, the same whichever order");
  it.todo("S1: a tombstone beats a zero-clock materialization");
  it.todo("S1: a newer edit beats an older tombstone (undelete)");
});

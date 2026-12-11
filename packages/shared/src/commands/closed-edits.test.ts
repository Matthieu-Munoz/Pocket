import { describe, it } from "vitest";

describe("closed-month edits", () => {
  it.todo(
    "L3: port closed-month-edits.test.ts: a transaction edited twice in a closed month logs two records (random ids)",
  );
  it.todo("L3: two devices' edits of the same transaction both stay");
  it.todo(
    "L3: a reopen tombstones the month's records; a record created before the month's live close is not listed",
  );
});

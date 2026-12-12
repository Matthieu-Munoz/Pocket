// checkIn.done (the service's markCheckInDone): one record per week under
// its natural key. The review and the banner are in views/checkin.test.ts.
import { describe, expect, it } from "vitest";
import type { IsoDate } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { idFor } from "../local/ids";
import { TestStore } from "../views/testing";

const monday = "2026-12-07" as IsoDate;

describe("checkIn.done", () => {
  it("writes the deterministic check-in record: the week's Monday, doneAt the first time", () => {
    const s = new TestStore(W, "2026-12-13" as IsoDate);
    s.at("2026-12-13" as IsoDate, "2026-12-13T18:05:00.000Z");
    const outcome = s.run({
      type: "checkIn.done",
      body: { week: "2026-12-11" },
    });
    const id = idFor("checkIn", [monday]);
    expect(outcome).toEqual({
      writes: [
        {
          kind: "checkIn",
          id,
          data: {
            id,
            week: monday,
            doneAt: "2026-12-13T18:05:00.000Z",
            createdAt: "2026-12-13T18:05:00.000Z",
            updatedAt: "2026-12-13T18:05:00.000Z",
          },
        },
      ],
      result: expect.objectContaining({ id, week: monday }),
      notes: [],
    });
    // Replayed later: the stored record, nothing written.
    s.at("2026-12-14" as IsoDate, "2026-12-14T08:00:00.000Z");
    expect(
      s.run({ type: "checkIn.done", body: { week: monday } }),
    ).toMatchObject({
      writes: [],
      result: { id, doneAt: "2026-12-13T18:05:00.000Z" },
    });
  });
});

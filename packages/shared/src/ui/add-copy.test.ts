import { expect, it } from "vitest";
import type { MonthKey } from "../domain/primitives";
import { addClosedNote } from "./add-copy";

const nov = "2026-11" as MonthKey;
const dec = "2026-12" as MonthKey;
const jan = "2027-01" as MonthKey;
const closed = (month: MonthKey) => ({ month, reopenedAt: null });

it("names the next open month, even if the user missed a close", () => {
  const reopened = { month: dec, reopenedAt: "2027-01-08T10:00:00Z" };
  for (const closes of [[closed(nov)], [closed(nov), reopened]]) {
    expect(addClosedNote(closes, nov, jan, true)).toBe(
      "Novembre 2026 est clôturé. La différence sera reportée sur décembre 2026.",
    );
    expect(addClosedNote(closes, dec, jan, true)).toBeNull();
    expect(addClosedNote(closes, nov, jan, false)).toBe(
      "Novembre 2026 est clôturé.",
    );
  }
  expect(addClosedNote([closed(dec), closed(nov)], nov, jan, true)).toBe(
    "Novembre 2026 est clôturé. La différence sera reportée sur janvier.",
  );
});

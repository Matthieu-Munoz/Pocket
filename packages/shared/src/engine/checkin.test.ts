// check-in lane (Phase 6). "Proven by", roadmap §4 Phase 6; the example week
// from docs/design/screens/weekly-check-in.md (Monday 7 → Sunday 13 December).
import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { weekOf } from "./calendar";
import { weekReview } from "./checkin";
import { NotImplementedError } from "./types";

const today = "2026-12-13" as IsoDate;
const input = buildMonthInput(W, "2026-12" as MonthKey);

describe("check-in (Phase 6)", () => {
  it.todo(
    "example week, with Friday's Courses 12,50 € and Saturday's Boulangerie 4,20 € (Espèces) added: spent 189,00 € (18900)",
  );
  it.todo("example week: Courses 34,50 € of 35 € (3450 of 3500)");
  it.todo(
    "example week: hors plan Pharmacie 7,40 € (740, 9 Dec) and Boulangerie 4,20 € (420, 12 Dec)",
  );
  it.todo(
    "example week: due next week (14 → 20 Dec) Netflix 13,49 € (1349) and Prêt étudiant 95 € (9500), both on the 15th",
  );
  it.todo(
    "example week, with Électricité validated at 71,20 € and Téléphone 15,99 € on the 12th: Compte courant 1 395,16 € (139516)",
  );
  it.todo("assigning a line to an unplanned expense works offline");
  it.todo(
    "example week: monthReminder décembre, 76575 left, 3329 per day, monthEnd 2027-01-04",
  );
  it.todo(
    "a week straddling décembre and janvier (with next): spending of both months, next week's due items of janvier, straddle set",
  );
  it.todo(
    "the first week: firstWeek is the setup date, before-Pocket entries not listed",
  );
  it.todo(
    "lateChanges lists the lateChange entries updated during the week; doneAt stays null (the caller fills it from check_ins)",
  );

  it("is a stub until Phase 6", () => {
    expect(() => weekReview(input, weekOf(today), today)).toThrow(
      NotImplementedError,
    );
  });
});

// What changed in a month between two reads of its close: what the owner
// reviewed, and what the store holds once the device has caught up. The close
// is refused while there is any (`month.close`), and both apps say them
// (`closeChangeTexts`), so the two never disagree.
import type { ClosePreview } from "../api/close";
import type { Id, IsoDate } from "../domain/primitives";
import type { Cents } from "../format/money";

export type CloseChange =
  /** A bill, or a purchase with no date, now waits for an answer. */
  | { kind: "waits"; lineId: Id; planned: Cents }
  /** One waiting was answered elsewhere: what it came to, 0 when it won't be. */
  | { kind: "answered"; lineId: Id; actual: Cents }
  | { kind: "date"; lineId: Id; dueDate: IsoDate }
  | { kind: "planned"; lineId: Id; from: Cents; to: Cents }
  | { kind: "actual"; lineId: Id; from: Cents; to: Cents }
  | { kind: "total"; of: CloseTotal; from: Cents; to: Cents };

/** Figures of the page that no line explains. */
export type CloseTotal =
  | "income"
  | "carriedIn"
  | "fixed"
  | "unplanned"
  | "carriedOut"
  | "sent"
  | "leftover";

type Waiting = { lineId: Id; planned: Cents; dueDate?: IsoDate };

const waiting = (p: ClosePreview) =>
  new Map<Id, Waiting>(
    [...p.unresolved, ...(p.undone ?? [])].map((w) => [w.lineId, w]),
  );

/** A kind's total less its lines: income with no line, what pots paid. */
const beyondLines = (p: ClosePreview, kind: "income" | "bill", total: Cents) =>
  total - p.lines.reduce((sum, l) => sum + (l.kind === kind ? l.actual : 0), 0);

export function closeChanges(
  before: ClosePreview,
  now: ClosePreview,
): CloseChange[] {
  const changes: CloseChange[] = [];
  const [was, waits] = [waiting(before), waiting(now)];
  const lines = (p: ClosePreview) => new Map(p.lines.map((l) => [l.lineId, l]));
  const [oldLines, newLines] = [lines(before), lines(now)];
  for (const { lineId, planned } of waits.values())
    if (!was.has(lineId)) changes.push({ kind: "waits", lineId, planned });
  for (const old of was.values()) {
    const { lineId } = old;
    const item = waits.get(lineId);
    if (!item)
      changes.push({
        kind: "answered",
        lineId,
        actual: newLines.get(lineId)?.actual ?? 0,
      });
    else if (item.planned !== old.planned)
      changes.push({
        kind: "planned",
        lineId,
        from: old.planned,
        to: item.planned,
      });
    else if (item.dueDate && item.dueDate !== old.dueDate)
      changes.push({ kind: "date", lineId, dueDate: item.dueDate });
  }

  // The other lines: what one waiting became is said above.
  for (const lineId of new Set([...oldLines.keys(), ...newLines.keys()])) {
    if (was.has(lineId) || waits.has(lineId)) continue;
    const [a, b] = [oldLines.get(lineId), newLines.get(lineId)];
    const real = [a?.actual ?? 0, b?.actual ?? 0] as const;
    const plan = [a?.planned ?? 0, b?.planned ?? 0] as const;
    if (real[0] !== real[1])
      changes.push({ kind: "actual", lineId, from: real[0], to: real[1] });
    else if (plan[0] !== plan[1])
      changes.push({ kind: "planned", lineId, from: plan[0], to: plan[1] });
  }

  const total = (of: CloseTotal, from: Cents, to: Cents, moved = from !== to) =>
    moved && changes.push({ kind: "total", of, from, to });
  total(
    "income",
    before.income,
    now.income,
    beyondLines(before, "income", before.income) !==
      beyondLines(now, "income", now.income),
  );
  total("carriedIn", before.carriedIn, now.carriedIn);
  total(
    "fixed",
    before.bills,
    now.bills,
    beyondLines(before, "bill", before.bills) !==
      beyondLines(now, "bill", now.bills),
  );
  total("unplanned", before.unplanned, now.unplanned);
  const [oldSent, sent] = [before.alreadySent, now.alreadySent];
  total(
    "sent",
    oldSent?.amount ?? 0,
    sent?.amount ?? 0,
    oldSent?.amount !== sent?.amount || oldSent?.potId !== sent?.potId,
  );
  // What follows from the rest is said only when nothing above explains it.
  if (changes.length === 0)
    total("carriedOut", before.rolloverCarried, now.rolloverCarried);
  if (changes.length === 0) total("leftover", before.leftover, now.leftover);
  return changes;
}

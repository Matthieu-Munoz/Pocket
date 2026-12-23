// The exact amount a pot gets each month, typed instead of stepped. The same
// trial, sentence and _Garder_ as − and + on the pot's page.
import type { Cents, Id, IsoDate } from "../../domain/primitives";
import type { MonthInput } from "../../engine/types";
import { formatMoney } from "../../format/money";
import { potView } from "./pot";

/** An undefined draft follows the line; null is a cleared field. Null without
 * exactly one monthly line to change. */
export function monthlySheet(
  input: MonthInput,
  today: IsoDate,
  id: Id,
  draft?: Cents | null,
) {
  const pot = input.pots.find((p) => p.id === id && !p.archivedAt);
  const editor = pot && potView(pot, input, today, draft ?? undefined).editor;
  if (!editor) return null;
  const amount = draft === undefined ? editor.amount : draft;
  // The engine keeps the line's own amount for one it can't try (under 10 €).
  const change = amount === editor.amount ? editor.change : null;
  return {
    title: editor.label,
    lineId: editor.lineId,
    amount,
    hint: change?.effect ?? null,
    spoken: change?.spoken ?? null,
    button: change?.keep ?? `Garder ${formatMoney(amount ?? editor.amount)}`,
    valid: change !== null,
  };
}

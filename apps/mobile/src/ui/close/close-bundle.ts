// `/close/[month]`'s state from the local store (local-first, Task RMT1):
// `closeBundle` (the web's `load-close.ts` reads, shared) as the states the
// screen draws. Every month is on the phone, so none is "unavailable" any
// more; the open month brings its overrides (the usual amounts the skips
// replace), the closed one its late change. Pure.
import {
  closeBundle,
  closeFirstText,
  type IsoDate,
  type LocalState,
  monthKeySchema,
  settingsResponseOf,
} from "@pocket/shared";
import { type CloseScreenState, closeLabel } from "./close-model";

export function buildCloseState(
  state: LocalState,
  today: IsoDate,
  param: string,
): CloseScreenState {
  const parsed = monthKeySchema.safeParse(param);
  if (!parsed.success) return { kind: "notFound" };
  const month = parsed.data;
  const bundle = closeBundle(state, { today, month });
  const first = settingsResponseOf(state)
    .rules.map((r) => r.fromMonth)
    .sort()[0];
  switch (bundle.kind) {
    case "notFound":
      return { kind: "notFound" };
    case "notOver":
      return { kind: "notOver", text: bundle.text };
    case "closeFirst":
      return {
        kind: "closeFirst",
        month: bundle.first,
        text: closeFirstText(bundle.first),
        button: closeLabel(bundle.first),
      };
    case "closed":
      return {
        kind: "closed",
        close: bundle.close,
        firstMonth: month === first,
        lateChange: bundle.lateChange,
        ...(bundle.split ? { split: bundle.split } : {}),
        pots: bundle.pots,
        transfers: bundle.transfers,
      };
    case "open":
      return {
        kind: "open",
        preview: bundle.preview,
        firstMonth: bundle.firstMonth,
        overrides: bundle.overrides,
        pots: bundle.pots,
      };
  }
}

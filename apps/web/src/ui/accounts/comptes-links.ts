import { type ComptesSelection, type Id, idSchema } from "@pocket/shared";
import { activityHref, EMPTY_QUERY } from "@/ui/activity/query";

export function transferHref(id?: Id) {
  return id ? `/accounts?pending=${id}#virements` : "/accounts#virements";
}

export function requestedPending(params: Pick<URLSearchParams, "get">) {
  return idSchema.safeParse(params.get("pending")).data;
}

/** All periods, including the operation's own day when the caller supplied
 * one. The filter remains useful when the transaction detail closes. */
export function accountActivity(
  subject: ComptesSelection | { kind: "line"; id: Id },
  tx?: Id,
) {
  const key =
    subject.kind === "account"
      ? "accounts"
      : subject.kind === "pot"
        ? "pots"
        : "lines";
  return activityHref(EMPTY_QUERY, {
    period: "all",
    [key]: [subject.id],
    tx: tx ?? null,
  });
}

/** One operation's page, over every period: nothing else is filtered. */
export function transactionHref(tx: Id) {
  return activityHref(EMPTY_QUERY, { period: "all", tx });
}

/** _Comptes archivés_, open over the list. */
export const ARCHIVES_HREF = "/accounts?archived=1";

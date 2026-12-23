import { idSchema, type TransactionType } from "@pocket/shared";
import { notFound } from "next/navigation";
import { AddOnStore } from "@/ui/add/add-on-store";
import type { AddParams, AddType } from "@/ui/add/draft";

const TYPES: readonly AddType[] = ["expense", "income", "transfer"];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const id = (v: string | string[] | undefined) => {
  const parsed = idSchema.safeParse(one(v));
  return parsed.success ? parsed.data : undefined;
};

/**
 * Add for its query (add.md § Routes): `?type=income`,
 * `?type=transfer&from=<id>`, `?line=<id>`, `?edit=<id>`, `?pot=<id>`
 * (_Payer avec cette poche_), `?refund=<id>` (_Rembourser_: the purchase
 * paid back), `?date=<day>` (a past month's last); `from` is the account of an expense or an income too. Links
 * are made with `addPath` (shared). An edit that isn't an id is a 404; whether an
 * id is a transaction Add can edit is the browser's store's to say
 * (`AddOnStore`). The page reads the query on the server (`AddRoute`), the
 * dialog in the browser (`AddDialogRoute`), so the intercepted route stays
 * static and its prefetch opens Add offline too (local-first).
 */
export function AddOnQuery({
  query,
  container,
}: {
  query: Record<string, string | string[] | undefined>;
  container: "dialog" | "page";
}) {
  const editRaw = one(query.edit);
  const editId = id(query.edit);
  if (editRaw !== undefined && !editId) notFound();
  const type = one(query.type) as TransactionType | undefined;
  const params: AddParams = {
    type: TYPES.includes(type as AddType) ? (type as AddType) : undefined,
    lineId: id(query.line),
    from: id(query.from),
    pot: id(query.pot),
    date: one(query.date),
  };
  return (
    <AddOnStore
      editId={editId}
      refundId={id(query.refund)}
      params={params}
      container={container}
      formKey={JSON.stringify(query)}
    />
  );
}

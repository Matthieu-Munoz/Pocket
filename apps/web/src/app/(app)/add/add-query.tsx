import { idSchema, type TransactionType } from "@pocket/shared";
import { AddNotFound, AddOnStore } from "@/ui/add/add-on-store";
import type { AddParams, AddType } from "@/ui/add/draft";

const TYPES: readonly AddType[] = ["expense", "income", "transfer"];

const id = (v: string | undefined) => {
  const parsed = idSchema.safeParse(v);
  return parsed.success ? parsed.data : undefined;
};

/**
 * Add for what its address asks (add.md § Routes): `#type=income`,
 * `#type=transfer&from=<id>`, `#line=<id>`, `#edit=<id>`, `#pot=<id>`
 * (_Payer avec cette poche_), `#refund=<id>` (_Rembourser_: the purchase
 * paid back), `#date=<day>` (a past month's last); `from` is the account of
 * an expense or an income too. Links are made with `addHref`. An edit that
 * isn't an id is a page that doesn't exist; whether an id is a transaction
 * Add can edit is the browser's store's to say (`AddOnStore`).
 */
export function AddOnQuery({
  query,
  container,
}: {
  query: Record<string, string | undefined>;
  container: "dialog" | "page";
}) {
  const editId = id(query.edit);
  if (query.edit !== undefined && !editId) return <AddNotFound />;
  const type = query.type as TransactionType | undefined;
  const params: AddParams = {
    type: TYPES.includes(type as AddType) ? (type as AddType) : undefined,
    lineId: id(query.line),
    from: id(query.from),
    pot: id(query.pot),
    date: query.date,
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

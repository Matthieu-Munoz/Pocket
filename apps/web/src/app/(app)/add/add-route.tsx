import { idSchema, type TransactionType } from "@pocket/shared";
import { notFound } from "next/navigation";
import { AddOnStore } from "@/ui/add/add-on-store";
import type { AddParams, AddType } from "@/ui/add/draft";

export type AddSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

const TYPES: readonly AddType[] = ["expense", "income", "transfer"];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const id = (v: string | string[] | undefined) => {
  const parsed = idSchema.safeParse(one(v));
  return parsed.success ? parsed.data : undefined;
};

/**
 * Add's query (add.md § Routes): `?type=income`, `?type=transfer&from=<id>`,
 * `?line=<id>`, `?edit=<id>`, `?pot=<id>` (_Payer avec cette poche_). An edit
 * that isn't an id is a 404; whether an id is a transaction Add can edit is
 * the browser's store's to say (`AddOnStore`).
 */
export async function AddRoute({
  searchParams,
  container,
}: {
  searchParams: AddSearchParams;
  container: "dialog" | "page";
}) {
  const query = await searchParams;
  const editRaw = one(query.edit);
  const editId = id(query.edit);
  if (editRaw !== undefined && !editId) notFound();
  const type = one(query.type) as TransactionType | undefined;
  const params: AddParams = {
    type: TYPES.includes(type as AddType) ? (type as AddType) : undefined,
    lineId: id(query.line),
    from: id(query.from),
    pot: id(query.pot),
  };
  return (
    <AddOnStore
      editId={editId}
      params={params}
      container={container}
      formKey={JSON.stringify(query)}
    />
  );
}

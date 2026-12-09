import { idSchema, type TransactionType } from "@pocket/shared";
import { notFound } from "next/navigation";
import { AddScreen } from "@/ui/add/add-screen";
import type { AddParams, AddType } from "@/ui/add/draft";
import { editLimits } from "@/ui/add/draft";
import { loadAddData } from "./load-add";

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
 * `?line=<id>`, `?edit=<id>`, `?pot=<id>` (_Payer avec cette poche_). An edit of a transaction that doesn't exist
 * (or that Add doesn't edit, an adjustment) is a 404.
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
  const data = await loadAddData(editId);
  if (editId && (!data.edit || !editLimits(data.edit))) notFound();
  const type = one(query.type) as TransactionType | undefined;
  const params: AddParams = {
    type: TYPES.includes(type as AddType) ? (type as AddType) : undefined,
    lineId: id(query.line),
    from: id(query.from),
    pot: id(query.pot),
  };
  return (
    <AddScreen
      // A new edit target or new query starts a fresh form.
      key={JSON.stringify(query)}
      data={data}
      params={params}
      container={container}
    />
  );
}

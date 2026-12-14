import { AddOnQuery } from "./add-query";

export type AddSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

/** `/add` loaded as a page: its query read on the server (`AddOnQuery`). */
export async function AddRoute({
  searchParams,
  container,
}: {
  searchParams: AddSearchParams;
  container: "dialog" | "page";
}) {
  return <AddOnQuery query={await searchParams} container={container} />;
}

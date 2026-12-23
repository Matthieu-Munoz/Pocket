"use client";
// Add on the browser's store (local-first plan, Task WT1): screen 1 still
// until the store opens (RW14), then `addBundle`. An edit of a
// transaction the store doesn't hold, or one Add doesn't edit (an
// adjustment), shows the not-found state the server's 404 used to.
import { addBundle, type Id } from "@pocket/shared";
import { StoreGated } from "@/local/gate";
import { useBundle, useToday } from "@/local/react";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";
import { addDataFrom } from "./add-local";
import { AddScreen } from "./add-screen";
import { AddSkeleton } from "./add-skeleton";
import { type AddParams, editLimits } from "./draft";

export type AddOnStoreProps = {
  editId: Id | undefined;
  /** _Rembourser_: the purchase paid back. One gone opens a plain Add. */
  refundId?: Id;
  params: AddParams;
  container: "dialog" | "page";
  /** The query as asked: a new one starts a fresh form. */
  formKey: string;
};

export function AddOnStore(props: AddOnStoreProps) {
  return (
    <StoreGated fallback={<AddSkeleton container={props.container} />}>
      {() => <AddRead {...props} />}
    </StoreGated>
  );
}

function AddRead({
  editId,
  refundId,
  params,
  container,
  formKey,
}: AddOnStoreProps) {
  const today = useToday();
  const data = useBundle(
    (state) => addDataFrom(addBundle(state, { today, editId, refundId })),
    [today, editId, refundId],
  );
  if (!data) return <AddSkeleton container={container} />;
  if (editId && (!data.edit || !editLimits(data.edit, data)))
    return <AddNotFound />;
  return (
    <AddScreen
      key={formKey}
      data={data}
      params={params}
      container={container}
    />
  );
}

/** The app's not-found page (R6, 09-content § Empty states). */
export function AddNotFound() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6">
      <EmptyState
        icon="search"
        title="Cette page n’existe pas."
        action={
          <Button variant="tonal" href="/plan">
            Aller au plan
          </Button>
        }
      />
    </div>
  );
}

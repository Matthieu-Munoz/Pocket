import { Suspense } from "react";
import { AddSkeleton } from "@/ui/add/add-skeleton";
import { OnlyOnAdd } from "@/ui/add/modal-slot";
import { LeavingDialog } from "@/ui/system/leaving-dialog";
import { AddDialogRoute } from "../../add/add-dialog-route";

/**
 * `/add` from inside the app: Add as a dialog over the current page
 * (add.md § Routes). Its query is read in the browser (`AddDialogRoute`),
 * so the route's prefetch holds all of it and Add opens offline too.
 * `LeavingDialog` plays its exit when the way out takes the route with it.
 */
export default function AddModal() {
  return (
    <OnlyOnAdd>
      <LeavingDialog>
        <Suspense fallback={<AddSkeleton container="dialog" />}>
          <AddDialogRoute />
        </Suspense>
      </LeavingDialog>
    </OnlyOnAdd>
  );
}

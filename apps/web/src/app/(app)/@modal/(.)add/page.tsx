import { Suspense } from "react";
import { OnlyOnAdd } from "@/ui/add/modal-slot";
import { AddRoute } from "../../add/add-route";

/** `/add` from inside the app: Add as a dialog over the current page (add.md § Routes). */
export default function AddModal({ searchParams }: PageProps<"/add">) {
  return (
    <OnlyOnAdd>
      <Suspense fallback={null}>
        <AddRoute searchParams={searchParams} container="dialog" />
      </Suspense>
    </OnlyOnAdd>
  );
}

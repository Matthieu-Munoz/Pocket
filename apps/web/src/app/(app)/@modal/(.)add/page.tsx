import { OnlyOnAdd } from "@/ui/add/modal-slot";
import { AddFromAddress } from "../../add/add-from-address";

/**
 * `/add` from inside the app: Add as a dialog over the current page
 * (add.md § Routes). The browser reads what it opens on (`AddFromAddress`),
 * so the route's prefetch holds all of it and Add opens offline too.
 */
export default function AddModal() {
  return (
    <OnlyOnAdd>
      <AddFromAddress container="dialog" />
    </OnlyOnAdd>
  );
}

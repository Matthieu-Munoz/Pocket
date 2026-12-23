"use client";

import { apiErrorMessage } from "@/lib/api";
import { Button } from "@/ui/system/button";
import { useSnackbar } from "@/ui/system/snackbar";

/** _Supprimer_ in a setup row's sheet (setup.md § Interactions). */
export function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="text"
      destructive
      flush="start"
      className="self-start"
      onClick={onClick}
    >
      Supprimer
    </Button>
  );
}

/**
 * Runs a removal, which answers with its undo: the snackbar says it is done
 * and offers _Annuler_ (patterns § Undo), except after a dialog (`asked`):
 * never both (patterns § Dialog rules). A failure says why.
 */
export function useRemoval() {
  const snackbar = useSnackbar();
  const fail = (error: unknown) => snackbar.show(apiErrorMessage(error));
  return async (
    done: string,
    remove: () => Promise<() => Promise<unknown>>,
    asked = false,
  ): Promise<void> => {
    try {
      const undo = await remove();
      if (asked) return snackbar.show(done);
      snackbar.show(done, {
        label: "Annuler",
        onAction: () => void undo().catch(fail),
      });
    } catch (error) {
      fail(error);
    }
  };
}

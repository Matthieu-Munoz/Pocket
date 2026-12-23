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
 * never both (patterns § Dialog rules). A failure says why. The row took the
 * focus with it: it goes to `next`, the button that adds one there.
 */
export function useRemoval() {
  const snackbar = useSnackbar();
  const fail = (error: unknown) => snackbar.show(apiErrorMessage(error));
  return async (
    done: string,
    remove: () => Promise<() => Promise<unknown>>,
    next: string,
    asked = false,
  ): Promise<void> => {
    try {
      const undo = await remove();
      requestAnimationFrame(() => {
        if (document.activeElement === document.body)
          document.getElementById(next)?.focus({ preventScroll: true });
      });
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

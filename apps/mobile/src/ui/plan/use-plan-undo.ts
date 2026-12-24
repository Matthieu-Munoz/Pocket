// What Plan's screens say once a write is done, with its _Annuler_
// (patterns § Undo), and when one is refused.
import { settle } from "../settle";
import { haptic } from "../system/haptics";
import { useSnackbar } from "../system/snackbar";
import { PLAN_COPY } from "./copy";
import type { Undo } from "./local-api";
import { writeErrorMessage } from "./useOnline";

export function usePlanUndo() {
  const snackbar = useSnackbar();
  const failed = (error: unknown) => {
    haptic("reject");
    snackbar.show({ message: writeErrorMessage(error) });
  };
  const done = (message: string, undo: Undo) =>
    snackbar.show({
      message,
      action: {
        label: PLAN_COPY.undo,
        onPress: () => settle(undo(), { failed }),
      },
    });
  return { done, failed };
}

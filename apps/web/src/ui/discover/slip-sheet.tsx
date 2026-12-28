"use client";
import {
  type DiscoveryKey,
  type DiscoverySlip,
  HOME_COPY,
} from "@pocket/shared";
import { useRef } from "react";
import { ObjectSheet } from "@/ui/objects/sheet";
import { SlipDetail } from "@/ui/objects/slip-stack";
import { useSnackbar } from "@/ui/system/snackbar";
import { useSheet } from "@/ui/system/use-sheet";

/**
 * A discovery slip's own detail, outside Home: what it says and _Plus tard_,
 * which puts it away for good on this device, with its _Annuler_. `more`
 * holds the stack until the sheet is answered.
 */
export function useSlipSheet(
  putAway: ((key: DiscoveryKey) => () => void) | undefined,
) {
  const snackbar = useSnackbar();
  const sheet = useSheet<DiscoverySlip>();
  const answer = useRef<((end?: "ignore") => void) | null>(null);
  const finish = (end?: "ignore") => {
    answer.current?.(end);
    answer.current = null;
    sheet.close();
  };
  const { shown } = sheet;
  return {
    more: (slip: DiscoverySlip) =>
      new Promise<"ignore" | undefined>((resolve) => {
        answer.current = resolve;
        sheet.show(slip);
      }),
    sheet: (
      <ObjectSheet
        open={sheet.open}
        onClose={() => finish()}
        title={shown?.title ?? ""}
      >
        {shown ? (
          <SlipDetail
            slip={shown}
            onChoose={(choice) => {
              const undo = putAway?.(shown.action.slip);
              finish("ignore");
              snackbar.show(
                choice.label,
                undo && { label: HOME_COPY.undo, onAction: undo },
              );
            }}
          />
        ) : null}
      </ObjectSheet>
    ),
  };
}

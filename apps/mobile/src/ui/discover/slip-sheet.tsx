// A discovery slip's own detail (onboarding design § One slip, on its own
// screen): what it says and _Plus tard_, which puts it away for good on this
// phone, with its _Annuler_.
import { type DiscoverySlip, HOME_COPY } from "@pocket/shared";
import { useState } from "react";
import { SlipDetail } from "../objects/SlipDetail";
import { InfoSheet } from "../system/InfoSheet";
import { useSnackbar } from "../system/snackbar";
import { putAway } from "./tried";

type Answer = "ignore" | false;

/** `more` holds the stack until the sheet has left, as Comptes' reviews do. */
export function useSlipSheet() {
  const snackbar = useSnackbar();
  const [asked, ask] = useState<{
    slip: DiscoverySlip;
    answer: (how: Answer) => void;
  } | null>(null);
  const end = (how: Answer) => {
    ask(null);
    asked?.answer(how);
  };
  return {
    more: (slip: DiscoverySlip) =>
      new Promise<Answer>((answer) => ask({ slip, answer })),
    sheet: asked ? (
      <InfoSheet cross title={asked.slip.title} onClose={() => end(false)}>
        {(close) => (
          <SlipDetail
            slip={asked.slip}
            onChoice={(choice) =>
              close(() => {
                const undo = putAway(asked.slip.action.slip);
                snackbar.show({
                  message: choice.label,
                  action: { label: HOME_COPY.undo, onPress: undo },
                });
                end("ignore");
              })
            }
          />
        )}
      </InfoSheet>
    ) : null,
  };
}

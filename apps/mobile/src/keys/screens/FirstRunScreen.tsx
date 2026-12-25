// _Où garder ton budget ?_ (sign-in.md § First run): the Android first run
// of a new Pocket. A Pocket that already has its 12 words or another live
// device is not new: this phone is added to it instead (/pair).
import { ApiError, KEYS_COPY as C } from "@pocket/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ELSEWHERE_ROUTE } from "@/sync-mode/mode";
import { Button } from "@/ui/system/Button";
import { RadioGroup } from "@/ui/system/RadioGroup";
import { type FirstRunChoice, NotNewPocketError } from "../first-run";
import { Note, Page, Para } from "../parts";
import { phoneFirstRunRoute, startFirstRun } from "../services";

export function FirstRunScreen() {
  const [choice, setChoice] = useState<FirstRunChoice>("synced");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    // Only a new Pocket starts here (no words yet, no other live device):
    // any other is joined by pairing. With sync off and the home another
    // phone, the data home's screen (local-only).
    phoneFirstRunRoute().then(
      (route) => {
        if (!live || route === "newPocket") return;
        router.replace(route === "dataHome" ? ELSEWHERE_ROUTE : "/pair");
      },
      (error: unknown) => {
        // No room for this phone: that page says so.
        if (live && error instanceof ApiError && error.code === "conflict")
          router.replace("/pair");
      },
    );
    return () => {
      live = false;
    };
  }, []);

  const go = () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    startFirstRun(choice).then(
      ({ words }) => router.replace(words ? "/phrase?first=1" : "/"),
      (error: unknown) => {
        if (error instanceof NotNewPocketError) {
          router.replace("/pair");
          return;
        }
        setBusy(false);
        setFailed(true);
      },
    );
  };

  return (
    <Page
      heading={C.firstRunTitle}
      focusHeading
      footer={
        <Button
          variant="primary"
          label={C.continue}
          onPress={go}
          loading={busy}
          fullWidth
        />
      }
    >
      <RadioGroup
        legend={C.firstRunTitle}
        legendHidden
        variant="card"
        value={choice}
        onChange={setChoice}
        disabled={busy}
        options={[
          {
            value: "synced",
            label: C.syncedChoice,
            description: C.syncedHelp,
            trailing: C.recommended,
            icon: "devices",
          },
          {
            value: "thisPhone",
            label: C.phoneChoice,
            description: C.phoneHelp,
            icon: "smartphone",
          },
        ]}
      />
      <Para small>{C.changeLater}</Para>
      <Note text={failed ? C.online : null} small />
    </Page>
  );
}

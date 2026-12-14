// _Où garder ton budget ?_ (sign-in.md § First run): the Android first run
// of a new Pocket. A Pocket that already has its 12 words (another device
// made it) is not new: this phone is added to it instead (/pair).
import { KEYS_COPY as C } from "@pocket/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Button } from "@/ui/system/Button";
import { RadioGroup } from "@/ui/system/RadioGroup";
import type { FirstRunChoice } from "../first-run";
import { Page, Para } from "../parts";
import { keysApi, startFirstRun } from "../services";

export function FirstRunScreen() {
  const [choice, setChoice] = useState<FirstRunChoice>("synced");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    keysApi.keysEnvelopeGet().then(
      ({ envelope }) => {
        if (live && envelope) router.replace("/pair");
      },
      () => {},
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
      () => {
        setBusy(false);
        setFailed(true);
      },
    );
  };

  return (
    <Page
      heading={C.firstRunTitle}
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
      {failed ? (
        <Para live small>
          {C.online}
        </Para>
      ) : null}
    </Page>
  );
}

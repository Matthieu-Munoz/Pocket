// The launch check (patterns.md § App update (Android)): once per process,
// when the phone is online, at most every 6 hours and never on the Add
// shortcut's cold start (the keypad keeps its 1,5 s). A newer build the
// person hasn't said _Plus tard_ to opens the launch dialog, which this hook
// returns for the root layout to render.
import { getLinkingURL } from "expo-linking";
import { type ReactNode, useEffect } from "react";
import { Platform } from "react-native";
import { useOnline } from "@/ui/plan/useOnline";
import { updater } from "./device";
import { UpdateDialog } from "./UpdateDialog";
import { useUpdateModel } from "./useUpdateModel";

let launchChecked = false;

export function useUpdateCheck(): ReactNode {
  const online = useOnline();
  const model = useUpdateModel();
  useEffect(() => {
    if (Platform.OS !== "android" || launchChecked || !online) return;
    launchChecked = true;
    void updater().launchCheck({ initialUrl: getLinkingURL(), online });
  }, [online]);
  if (!model.dialog) return null;
  return (
    <UpdateDialog
      onInstall={() => void updater().install()}
      onLater={() => updater().later()}
    />
  );
}

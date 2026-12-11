// The reminders at the root (Phase 6 plan, Task N2): the channels at launch,
// the scheduler run after each sync, each save (a reminder changed in
// _Réglages_ is one) and each return to the foreground (the permission or
// the clock may have changed meanwhile), the taps routed once the splash is
// gone, and the explanation dialog, which this hook returns for the root
// layout to render over Home.
import { type Href, router, usePathname } from "expo-router";
import {
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { AppState, Platform } from "react-native";
import { onDataChange } from "@/data/habits";
import { useLocalData } from "@/data/local";
import {
  askPermission,
  ensureChannels,
  markExplained,
  permissionStore,
  presentInForeground,
  refreshPermission,
  reschedule,
  routeTaps,
  wasExplained,
} from "./device";
import { PermissionDialog } from "./PermissionDialog";
import { shouldExplain } from "./permission";

let started = false;

/** `ready`: the splash is gone (taps and the dialog wait for it). */
export function useNotificationsBootstrap(ready = true): ReactNode {
  const android = Platform.OS === "android";
  const { data } = useLocalData();
  const pathname = usePathname();
  const permission = useSyncExternalStore(
    permissionStore.subscribe,
    permissionStore.get,
    permissionStore.get,
  );
  const [explained, setExplained] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!android || started) return;
    started = true;
    presentInForeground();
    refreshPermission().catch(() => {});
    ensureChannels()
      .catch(() => {})
      .then(() => reschedule());
    onDataChange(() => void reschedule());
    AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshPermission().then(() => reschedule());
    });
  }, [android]);

  useEffect(() => {
    if (!android || !ready) return;
    return routeTaps((path) => router.push(path as Href));
  }, [android, ready]);

  useEffect(() => {
    if (!android) return;
    void wasExplained().then(setExplained);
  }, [android]);

  const setupDone = data ? data.settings.setupDoneAt !== null : false;
  const due =
    android &&
    ready &&
    explained === false &&
    shouldExplain({
      permission,
      setupDone,
      explained,
      onHome: pathname === "/",
    });
  useEffect(() => {
    if (!due) return;
    // Once: whatever the answer, Pocket doesn't ask again on its own.
    setOpen(true);
    setExplained(true);
    void markExplained();
  }, [due]);

  if (!open) return null;
  return (
    <PermissionDialog
      onEnable={() => {
        setOpen(false);
        void askPermission();
      }}
      onLater={() => setOpen(false)}
    />
  );
}

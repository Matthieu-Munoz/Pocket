// The app lock on screen (app-lock.md): the lock screen over whatever was
// open (the brand surface, the pocket with a lock inside, _Pocket est
// verrouillé_, _Déverrouiller_ as a text button on the blue), the gate that
// puts it there, and Réglages › Sécurité.
//
// The lock is an overlay above the whole app rather than a pushed route: a
// route could be replaced by a launch redirect (the keys, the sign-in) and
// would leave the screen it covers mounted on top of it on back; the overlay
// covers the stack, the splash and the quick-add keypad alike, and hides
// them from TalkBack while it shows. It opens in a window of its own (React
// Native's Modal, an Android dialog): Expo UI's sheets and dialogs each open
// in theirs, above the activity's, so a view drawn in the activity would
// leave an open sheet's figures on screen, and tappable, above the lock. A
// window added after them goes above them.
import { size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  Modal,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { usePairingLockNote } from "@/keys/pairing-lock-note";
import { RowDivider } from "@/keys/RowDivider";
import { ACCOUNT_COPY } from "@/ui/account/copy";
import { textStyle } from "@/ui/fonts";
import { PocketMark } from "@/ui/pocket/PocketMark";
import { SettingsSection } from "@/ui/settings/SettingsBlock";
import { Button } from "@/ui/system/Button";
import { BUTTON_METRICS } from "@/ui/system/button-look";
import { Icon } from "@/ui/system/Icon";
import { RowMotion } from "@/ui/system/RowMotion";
import { Switch } from "@/ui/system/Switch";
import { useTheme } from "@/ui/theme";
import { SAFETY_COPY as C } from "./copy";
import { useLockedSignOut } from "./LockedSignOut";
import {
  appLock,
  openSecuritySettings,
  phoneHasScreenLock,
} from "./lock-device";
import { lockOnAppState } from "./lock-model";

const MARK = 96;

/**
 * The lock screen (tests render it): only the brand surface, its pocket, and
 * why to unlock when a pairing code waits.
 */
export function LockScreen({
  note = null,
  onUnlock,
  signOut,
}: {
  note?: string | null;
  onUnlock: () => void;
  /** The lock's setting can't be read: the other way out. */
  signOut?: { busy: boolean; start: () => void };
}): ReactNode {
  const { pocket } = useTheme();
  return (
    <View
      testID="lock-screen"
      style={[
        StyleSheet.absoluteFill,
        styles.lock,
        { backgroundColor: pocket.brand },
      ]}
    >
      <StatusBar style="light" />
      <View style={styles.mark}>
        <PocketMark size={MARK} body={pocket.onBrand} bar={pocket.highlight} />
        <View style={styles.lockIcon}>
          <Icon name="lock" color={pocket.brand} size={size.icon} />
        </View>
      </View>
      <Text
        accessibilityRole="header"
        style={[textStyle("titleLarge"), { color: pocket.onBrand }]}
      >
        {C.locked}
      </Text>
      {note ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            textStyle("bodyMedium"),
            styles.note,
            { color: pocket.onBrand },
          ]}
        >
          {note}
        </Text>
      ) : null}
      <Button
        variant="text"
        tone="onBrand"
        icon="fingerprint"
        label={C.unlock}
        onPress={onUnlock}
        style={styles.unlock}
        testID="lock-unlock"
      />
      {signOut ? (
        <Button
          variant="text"
          tone="onBrand"
          icon="logout"
          label={ACCOUNT_COPY.signOut}
          onPress={signOut.start}
          loading={signOut.busy}
          style={styles.unlock}
          testID="lock-sign-out"
        />
      ) : null}
    </View>
  );
}

/**
 * Wraps the app (the root layout): with the lock on, the lock screen from
 * launch and after 5 minutes away, the system prompt opening over it at once
 * (and again on _Déverrouiller_); back leaves Pocket.
 */
export function LockGate({ children }: { children: ReactNode }): ReactNode {
  const state = useSyncExternalStore(
    appLock.subscribe,
    appLock.getState,
    appLock.getState,
  );
  const locked = state === "locked";
  const note = usePairingLockNote();
  const unread = locked && appLock.unread();
  const signOut = useLockedSignOut(() => {
    router.replace("/sign-in");
    void appLock.signedOut();
  });

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) =>
      lockOnAppState(appLock, next),
    );
    // In front already at the first look; if not, the change says when.
    if (AppState.currentState === "active") appLock.foreground();
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!locked) return;
    AccessibilityInfo.announceForAccessibility(C.locked);
    // The prompt at once, over the lock's window, while Pocket is in front
    // (lock-model.ts: then again on return, if the system cancelled it).
    void appLock.promptIfOwed();
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      BackHandler.exitApp();
      return true;
    });
    return () => back.remove();
  }, [locked]);

  return (
    <View style={styles.app}>
      <View
        style={styles.app}
        importantForAccessibility={locked ? "no-hide-descendants" : "auto"}
      >
        {children}
      </View>
      {locked ? (
        <Modal
          visible
          transparent={false}
          animationType="none"
          statusBarTranslucent
          navigationBarTranslucent
          onRequestClose={() => BackHandler.exitApp()}
        >
          <LockScreen
            note={unread ? (signOut.note ?? C.lockUnread) : note}
            onUnlock={() => void appLock.unlock()}
            signOut={unread ? signOut : undefined}
          />
        </Modal>
      ) : null}
      {unread ? signOut.dialog : null}
    </View>
  );
}

/** _Sécurité_ from what it shows (tests render this). */
export function SecurityContent({
  enabled,
  screenLock,
  onToggle,
  onOpenSettings,
}: {
  enabled: boolean;
  /** Whether the phone has a screen lock; null while read. */
  screenLock: boolean | null;
  onToggle: (on: boolean) => void;
  onOpenSettings: () => void;
}): ReactNode {
  const { colors } = useTheme();
  const missing = screenLock === false;
  return (
    <SettingsSection title={C.securityTitle}>
      {/* One child of the block: the note's line comes and goes with it. */}
      <View>
        <RowMotion scope={screenLock === null ? "reading" : "read"}>
          {missing ? (
            <View key="missing">
              <View style={styles.missing} testID="lock-no-screen-lock">
                <View style={styles.missingLine}>
                  <Icon name="info" color={colors.onSurfaceVariant} />
                  <Text
                    style={[
                      textStyle("bodyMedium"),
                      styles.missingText,
                      { color: colors.onSurface },
                    ]}
                  >
                    {C.noScreenLock}
                  </Text>
                </View>
                <Button
                  variant="text"
                  label={C.openSettings}
                  onPress={onOpenSettings}
                  style={styles.missingAction}
                />
              </View>
              <RowDivider />
            </View>
          ) : null}
        </RowMotion>
        <Switch
          label={C.lockSwitch}
          supportingText={C.lockHelp}
          checked={enabled}
          disabled={missing && !enabled}
          onChange={onToggle}
          testID="lock-switch"
        />
      </View>
    </SettingsSection>
  );
}

/**
 * Réglages › Sécurité (Android): _Verrouiller Pocket_; with no screen lock on
 * the phone, the row saying so above a switch that can only be turned off,
 * checked again when Pocket comes back from Android's settings. The switch
 * moves once the system prompt says yes (lock-model.ts).
 */
export function SecuritySection(): ReactNode {
  const enabled = useSyncExternalStore(
    appLock.subscribe,
    appLock.enabled,
    appLock.enabled,
  );
  const [screenLock, setScreenLock] = useState<boolean | null>(null);
  const check = useCallback(() => {
    phoneHasScreenLock().then(setScreenLock);
  }, []);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") check();
    });
    return () => sub.remove();
  }, [check]);
  return (
    <SecurityContent
      enabled={enabled}
      screenLock={screenLock}
      onToggle={(on) => void appLock.setEnabled(on)}
      onOpenSettings={() => void openSecuritySettings().catch(() => {})}
    />
  );
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  lock: {
    alignItems: "center",
    justifyContent: "center",
    gap: space[4],
    padding: space[6],
  },
  mark: { alignItems: "center", justifyContent: "center" },
  note: { textAlign: "center" },
  // Over the button's own start edge: everything here is centered.
  unlock: { alignSelf: "center" },
  // Inside the pocket's body, under its bar.
  lockIcon: { position: "absolute", top: MARK * 0.42 },
  missing: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[1],
    gap: space[1],
  },
  missingLine: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[4],
  },
  missingText: { flex: 1 },
  // On the note's text column (past the icon and its gap): the text
  // button's own padding sits out in the margin (AM18).
  missingAction: {
    alignSelf: "flex-start",
    marginLeft: size.icon + space[4] - BUTTON_METRICS.paddingHorizontal,
  },
});

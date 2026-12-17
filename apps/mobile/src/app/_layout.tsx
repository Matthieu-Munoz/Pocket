// Root: the theme, then the tabs. Sign-in comes first only when nobody has
// signed in on this phone (local-first plan, Task MA1): an expired session
// never blocks the budget, it only stops sending (screens/sign-in.md). On Android the native splash goes as soon as the activity
// starts, onto a window background that draws the same picture
// (plugins/splash-handoff.js); the animated splash (rebrand spec § The
// animated splash) then covers the first screen until the app is ready. For
// the Add shortcut there is no animated splash: the keypad draws over that
// background as soon as it renders.
// First: newId() needs Web Crypto, which Hermes lacks.
import "@/data/crypto";
// Binds the local store to the session (sign-out's count and wipe, the
// relay's token).
import "@/data/local-store/startup";
import { getLinkingURL } from "expo-linking";
import { type Href, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { setBackgroundColorAsync } from "expo-system-ui";
import { type ComponentProps, useEffect, useState } from "react";
import { AppState, Platform, StyleSheet, View } from "react-native";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { useReducedMotion as useInitialReducedMotion } from "react-native-reanimated";
import { hasSession, routeFor, useSession } from "@/data/auth";
import { localController } from "@/data/local-store/device";
import { useKeysRedirect } from "@/keys";
import { PendingPairing } from "@/keys/PendingPairing";
import { useNotificationsBootstrap } from "@/notifications";
import { LockGate } from "@/safety";
import { useSyncModeWatch } from "@/sync-mode/watch";
import { OPEN_ROUTES, SIGNED_IN_ROUTES } from "@/ui/account/routes";
import { useRevokedRedirect } from "@/ui/account/useRevokedRedirect";
import { useFontScaleRelayout } from "@/ui/font-scale-relayout";
import {
  HOME_READY_CAP_MS,
  homeReady,
  opensOnHome,
  splashGate,
} from "@/ui/home/home-ready";
import { startAutomatic } from "@/ui/home/writes";
import { useSessionStore } from "@/ui/session-store";
import { useFirstRun } from "@/ui/setup/useFirstRun";
import { watchBackground } from "@/ui/shared-month";
import { AnimatedSplash } from "@/ui/splash/AnimatedSplash";
import { splashMode } from "@/ui/splash/mode";
import { SplashTargetProvider } from "@/ui/splash/target";
import { SnackbarHost } from "@/ui/system/snackbar";
import { transitionListeners } from "@/ui/system/snackbar/transition";
import { useReducedMotion } from "@/ui/system/useReducedMotion";
import { PocketThemeProvider, useTheme } from "@/ui/theme";
import { useUpdateCheck } from "@/update";

// The local store opens now, while the first frame renders, not when Home
// first asks (the cold start, Outcome of wave LB); the automatic entries due
// are logged once it is open, then after each pull and day change.
void localController().open();
startAutomatic();

/** Dev only: hold the splash this many ms to watch its loop (EXPO_PUBLIC_SLOW_SPLASH). */
const DEV_HOLD_MS = __DEV__
  ? Number(process.env.EXPO_PUBLIC_SLOW_SPLASH ?? 0) || 0
  : 0;

/** The group editor: a sheet over Plan (plan.md § Routes). */
const SCREEN_OPTIONS: Partial<
  Record<
    (typeof SIGNED_IN_ROUTES)[number],
    ComponentProps<typeof Stack.Screen>["options"]
  >
> = {
  "plan/group/[id]": {
    presentation: "transparentModal",
    animation: "fade",
    contentStyle: { backgroundColor: "transparent" },
  },
};

export default function RootLayout() {
  return (
    // The keyboard's live height and the focused field for every screen and
    // sheet (patterns § Keyboard and IME). Edge to edge, it leaves the
    // window's insets alone; the window isn't resized for the keyboard.
    <KeyboardProvider>
      <PocketThemeProvider>
        <SplashTargetProvider>
          {/* The app lock over everything, the splash and the quick-add
              keypad included, from the first frame (app-lock.md). */}
          <LockGate>
            <RootNavigator />
          </LockGate>
        </SplashTargetProvider>
      </PocketThemeProvider>
    </KeyboardProvider>
  );
}

function RootNavigator() {
  const theme = useTheme();
  // Reanimated supplies the first frame. Android preference changes must
  // also reach the stack while the app stays open.
  const reducedMotion = useReducedMotion(useInitialReducedMotion());
  // Decided once, on the first render: the animated splash, the still mark
  // (reduced motion), or none when the Add shortcut opened the app.
  const [mode] = useState(() =>
    splashMode({
      platform: Platform.OS,
      initialUrl: getLinkingURL(),
      reducedMotion,
    }),
  );
  const [splashDone, setSplashDone] = useState(mode === "skip");
  const [held, setHeld] = useState(DEV_HOLD_MS > 0);
  // Home is the first screen unless a link opened another (the Add
  // shortcut skips the splash altogether).
  const [homeFirst] = useState(() => opensOnHome(getLinkingURL()));
  // Nobody signed in here: the sign-in screen, not Home, follows the splash.
  const session = useSession();
  const mustSignIn = routeFor(session) === "signIn";
  const [isHomeReady] = useSessionStore(homeReady);
  const [timedOut, setTimedOut] = useState(false);
  // Activity and Plan's month goes back to the current one after 30 minutes
  // in the background (patterns § Month navigation).
  useEffect(() => watchBackground(AppState), []);
  // A first launch opens setup at its first step (setup.md § Routes).
  useFirstRun();
  // The keys (keys-ux): a rotation left halfway, the owner's migration, the
  // first run, the restore, or pairing again after another device's rotation.
  // Only once the session is read: before, nobody is signed in for the relay.
  useKeysRedirect(hasSession(session));
  // The sync mode as the server says it (local-only): the data home keeps
  // `local`; a phone that isn't the home gives way to /sync/elsewhere.
  useSyncModeWatch(hasSession(session));
  // A 401 `device_revoked`: this phone was removed, /revoked says so.
  useRevokedRedirect(session);
  // The launch check for a newer APK; its dialog shows once the splash is gone.
  const updateDialog = useUpdateCheck();
  // The reminders: scheduled after each sync and save, taps routed and the
  // permission's explanation over Home, once the splash is gone.
  const remindersDialog = useNotificationsBootstrap(splashDone);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(false), DEV_HOLD_MS);
    return () => clearTimeout(timer);
  }, [held]);
  useEffect(() => {
    if (splashDone) return;
    const timer = setTimeout(() => setTimedOut(true), HOME_READY_CAP_MS);
    return () => clearTimeout(timer);
  }, [splashDone]);
  // Home's first figures gate the splash, which then flies into the hero
  // (rebrand plan Task O7 Step 5); never longer than the cap.
  const { ready, awaitTarget } = splashGate({
    mode,
    homeFirst: homeFirst && !mustSignIn,
    homeReady: isHomeReady,
    held,
    timedOut,
  });
  // Once the splash has left, the window under the screens is the page, not
  // the splash picture it starts with (plugins/splash-handoff.js).
  const surface = theme.colors.surface;
  useEffect(() => {
    if (Platform.OS !== "android" || !splashDone) return;
    setBackgroundColorAsync(surface).catch(() => {});
  }, [splashDone, surface]);
  return (
    <>
      <FontScaleRelayout />
      <StatusBar style={theme.dark ? "light" : "dark"} />
      {/* One snackbar host for every screen (system-components § Snackbars). */}
      <SnackbarHost>
        {/* Android's default stack transitions for pushed routes (11-platforms § Navigation). */}
        <Stack
          screenListeners={transitionListeners}
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.colors.surface },
          }}
        >
          {/* Every screen but sign-in is behind the gate: Expo Router adds
              any route not declared here unguarded, so a reminder's link
              would open its screen with nobody signed in (routes.ts). A
              route name, as SDK 58's docs ask (a link is deprecated there);
              the typed routes only know links, hence the cast. */}
          <Stack.Protected guard={!mustSignIn} redirectTo={"sign-in" as Href}>
            {SIGNED_IN_ROUTES.map((name) => (
              <Stack.Screen
                key={name}
                name={name}
                options={
                  name === "plan/line/[id]" ||
                  name === "plan/instalment/new" ||
                  name === "plan/set-aside/new" ||
                  name === "subscriptions"
                    ? { animation: reducedMotion ? "none" : "slide_from_right" }
                    : SCREEN_OPTIONS[name]
                }
              />
            ))}
          </Stack.Protected>
          {OPEN_ROUTES.map((name) => (
            <Stack.Screen key={name} name={name} />
          ))}
        </Stack>
        {/* A pairing code a link brought asks first, under the app lock; the
            launch's other dialogs follow. */}
        <PendingPairing
          ready={splashDone}
          otherwise={updateDialog ?? remindersDialog}
        />
      </SnackbarHost>
      {splashDone ? null : (
        <AnimatedSplash
          mode={mode === "still" ? "still" : "animate"}
          ready={ready}
          // Home's hero registers itself as the brand surface to fly into.
          awaitTarget={awaitTarget}
          onDone={() => setSplashDone(true)}
        />
      )}
    </>
  );
}

/**
 * A view of nothing, remounted a moment after each font size change: the
 * commit that lays every text out again at the new scale, so rows restack
 * in place (Phase 7, MK2; plugins/font-scale.js, ui/font-scale.ts).
 */
function FontScaleRelayout() {
  const nudge = useFontScaleRelayout();
  return <View key={nudge} pointerEvents="none" style={styles.nothing} />;
}

const styles = StyleSheet.create({
  nothing: { position: "absolute", width: 0, height: 0 },
});

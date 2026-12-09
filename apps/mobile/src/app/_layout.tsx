// Root: the theme, then the tabs. There is no login: the app opens straight
// into its screens. On Android the animated splash (rebrand spec § The
// animated splash) covers the first screen until the app is ready; elsewhere,
// and for the Add shortcut, the native splash hides once the first screen
// has rendered.
// First: newId() needs Web Crypto, which Hermes lacks.
import "@/data/crypto";
import { getLinkingURL } from "expo-linking";
import { SplashScreen, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import {
  HOME_READY_CAP_MS,
  homeReady,
  opensOnHome,
  splashGate,
} from "@/ui/home/home-ready";
import { useSessionStore } from "@/ui/session-store";
import { useFirstRun } from "@/ui/setup/useFirstRun";
import { watchBackground } from "@/ui/shared-month";
import { AnimatedSplash } from "@/ui/splash/AnimatedSplash";
import { splashMode } from "@/ui/splash/mode";
import { SplashTargetProvider } from "@/ui/splash/target";
import { SnackbarHost } from "@/ui/system/snackbar";
import { PocketThemeProvider, useTheme } from "@/ui/theme";

SplashScreen.preventAutoHideAsync();

/** Dev only: hold the splash this many ms to watch its loop (EXPO_PUBLIC_SLOW_SPLASH). */
const DEV_HOLD_MS = __DEV__
  ? Number(process.env.EXPO_PUBLIC_SLOW_SPLASH ?? 0) || 0
  : 0;

export default function RootLayout() {
  return (
    <PocketThemeProvider>
      <SplashTargetProvider>
        <RootNavigator />
      </SplashTargetProvider>
    </PocketThemeProvider>
  );
}

function RootNavigator() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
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
  const [isHomeReady] = useSessionStore(homeReady);
  const [timedOut, setTimedOut] = useState(false);
  // Activity and Plan's month goes back to the current one after 30 minutes
  // in the background (patterns § Month navigation).
  useEffect(() => watchBackground(AppState), []);
  // A first launch opens setup at its first step (setup.md § Routes).
  useFirstRun();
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
    homeFirst,
    homeReady: isHomeReady,
    held,
    timedOut,
  });
  // Without the animated splash, the native one goes as soon as the first
  // screen renders; with it, AnimatedSplash hides the native one itself.
  useEffect(() => {
    if (mode === "skip") SplashScreen.hide();
  }, [mode]);
  return (
    <>
      <StatusBar style={theme.dark ? "light" : "dark"} />
      {/* One snackbar host for every screen (system-components § Snackbars). */}
      <SnackbarHost>
        {/* Android's default stack transitions for pushed routes (11-platforms § Navigation). */}
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.colors.surface },
          }}
        >
          <Stack.Screen name="(tabs)" />
          {/* The group editor: a sheet over Plan (plan.md § Routes). */}
          <Stack.Screen
            name="plan/group/[id]"
            options={{
              presentation: "transparentModal",
              animation: "fade",
              contentStyle: { backgroundColor: "transparent" },
            }}
          />
        </Stack>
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

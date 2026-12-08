// Root: the theme, then the session gate. Signed out (or expired), only the
// login screen exists; signed in, the tabs. A 401 anywhere flips the session,
// so the login screen covers everything and the tabs' history is dropped.
import { getLinkingURL } from "expo-linking";
import { SplashScreen, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSessionCheck } from "@/data/api";
import { useSession } from "@/data/auth";
import { AnimatedSplash } from "@/ui/splash/AnimatedSplash";
import { splashMode } from "@/ui/splash/mode";
import { SplashTargetProvider } from "@/ui/splash/target";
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
  const { status } = useSession();
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  // Decided once, on the first render: the animated splash (rebrand spec
  // § The animated splash), or none when the Add shortcut opened the app.
  const [mode] = useState(() =>
    splashMode({
      platform: Platform.OS,
      initialUrl: getLinkingURL(),
      reducedMotion,
    }),
  );
  const [splashDone, setSplashDone] = useState(mode === "skip");
  const [held, setHeld] = useState(DEV_HOLD_MS > 0);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(false), DEV_HOLD_MS);
    return () => clearTimeout(timer);
  }, [held]);
  const ready = status !== "loading" && !held;
  // Without the animated splash, the native one stays until the stored token
  // has been read; with it, AnimatedSplash hides the native one itself.
  if (mode === "skip" && ready) SplashScreen.hide();
  const signedIn = status === "signedIn";
  useSessionCheck(signedIn);
  return (
    <>
      <StatusBar style={theme.dark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade",
          contentStyle: { backgroundColor: theme.colors.surface },
        }}
      >
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" />
        </Stack.Protected>
      </Stack>
      {splashDone || mode === "skip" ? null : (
        <AnimatedSplash
          mode={mode}
          ready={ready}
          // Login registers a brand surface (Home's hero will, in Phase 3).
          awaitTarget={ready && !signedIn}
          onDone={() => setSplashDone(true)}
        />
      )}
    </>
  );
}

// Root: the theme, then the session gate. Signed out (or expired), only the
// login screen exists; signed in, the tabs. A 401 anywhere flips the session,
// so the login screen covers everything and the tabs' history is dropped.
import { SplashScreen, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSessionCheck } from "@/data/api";
import { useSession } from "@/data/auth";
import { PocketThemeProvider, useTheme } from "@/ui/theme";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <PocketThemeProvider>
      <RootNavigator />
    </PocketThemeProvider>
  );
}

function RootNavigator() {
  const { status } = useSession();
  const theme = useTheme();
  // Keep the splash screen until the stored token has been read.
  if (status !== "loading") SplashScreen.hide();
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
    </>
  );
}

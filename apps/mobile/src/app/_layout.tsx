// Root: the theme, then the tabs. There is no login: the app opens straight
// into its screens. Expo Router hides the splash screen once the first
// screen has rendered.
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { PocketThemeProvider, useTheme } from "@/ui/theme";

export default function RootLayout() {
  return (
    <PocketThemeProvider>
      <RootNavigator />
    </PocketThemeProvider>
  );
}

function RootNavigator() {
  const theme = useTheme();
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
        <Stack.Screen name="(tabs)" />
      </Stack>
    </>
  );
}

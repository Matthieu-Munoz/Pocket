// The four destinations (bars spec § Android build): expo-router's JS tabs
// with Pocket's bottom chrome as the tab bar, the dock, Add, the back-to-now
// accessory and the scroll-edge fade, drawn over the screens
// (`BottomChrome`). Each tab keeps its own state; destinations fade through
// (no slide, no haptic); screens mount when first shown. The headers are
// the screens' own (`Screen`). Pushed routes (Add, a line, a transaction,
// Abonnements, setup) sit on the root stack, so the chrome hides under them
// and Android back pops them.
import { Tabs } from "expo-router/js-tabs";
import { BottomChrome } from "@/ui/bars/BottomChrome";
import { COPY } from "@/ui/copy";
import { useTheme } from "@/ui/theme";

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      tabBar={(props) => <BottomChrome {...props} />}
      screenOptions={{
        headerShown: false,
        animation: "fade",
        lazy: true,
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      <Tabs.Screen name="index" options={{ title: COPY.tabs.home }} />
      <Tabs.Screen name="activity" options={{ title: COPY.tabs.activity }} />
      <Tabs.Screen name="plan" options={{ title: COPY.tabs.plan }} />
      <Tabs.Screen name="accounts" options={{ title: COPY.tabs.accounts }} />
    </Tabs>
  );
}

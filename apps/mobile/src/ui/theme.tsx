// The app's theme: Pocket's role map for the device's scheme (light, dark, or
// high contrast), shared by React Native views and Expo UI's `Host`
// (11-platforms § Theming native components).
import {
  createContext,
  type ReactNode,
  use,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useColorScheme } from "react-native";
import { highContrastNow, subscribeHighContrast } from "./contrast";
import { schemeFor, type Theme, themeFor } from "./theme-map";

export { type Theme, themeFor };

const ThemeContext = createContext<Theme>(themeFor("light"));

export function PocketThemeProvider({ children }: { children: ReactNode }) {
  const dark = useColorScheme() === "dark";
  // The system contrast level (Color contrast: High), not "High contrast text".
  const highContrast = useSyncExternalStore(
    subscribeHighContrast,
    highContrastNow,
  );
  const scheme = schemeFor({ dark, highContrast });
  const theme = useMemo(() => themeFor(scheme), [scheme]);
  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  return use(ThemeContext);
}

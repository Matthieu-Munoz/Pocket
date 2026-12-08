// The app's theme: Pocket's role map for the device's scheme (light, dark, or
// high contrast), shared by React Native views and Expo UI's `Host`
// (11-platforms § Theming native components).
import {
  type ColorRoles,
  type GroupColor,
  type GroupColors,
  groups,
  type PocketColors,
  pocket,
  type Scheme,
} from "@pocket/tokens";
import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AccessibilityInfo, useColorScheme } from "react-native";
import { schemeFor, toHostColors } from "./theme-map";

export type Theme = {
  scheme: Scheme;
  /** Dark or high-contrast dark: drives the status bar and Compose's base palette. */
  dark: boolean;
  /** Every Material 3 role for `scheme`. */
  colors: ColorRoles;
  /** Pocket's semantic colors (ink, pencil, highlight…) for `scheme`. */
  pocket: PocketColors;
  /** A group color's container, on-container and accent for `scheme`. */
  group: (color: GroupColor) => GroupColors;
};

export function themeFor(scheme: Scheme): Theme {
  return {
    scheme,
    dark: scheme === "dark" || scheme === "highContrastDark",
    colors: toHostColors(scheme),
    pocket: pocket[scheme],
    group: (color) => groups[color][scheme],
  };
}

const ThemeContext = createContext<Theme>(themeFor("light"));

/** Android's high-contrast text setting, kept in sync while the app runs. */
function useHighContrast(): boolean {
  const [highContrast, setHighContrast] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isHighTextContrastEnabled()
      .then((on) => {
        if (live) setHighContrast(on);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "highTextContrastChanged",
      (on: boolean) => setHighContrast(on),
    );
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return highContrast;
}

export function PocketThemeProvider({ children }: { children: ReactNode }) {
  const dark = useColorScheme() === "dark";
  const highContrast = useHighContrast();
  const scheme = schemeFor({ dark, highContrast });
  const theme = useMemo(() => themeFor(scheme), [scheme]);
  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  return use(ThemeContext);
}

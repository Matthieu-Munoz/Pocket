// Expo UI's `Host` themed with Pocket's full role map. Every Compose component
// in the app sits in one of these, so nothing falls back to Material You
// wallpaper colors or the M3 baseline (11-platforms § Theming native components).
import { Host, type HostProps } from "@expo/ui/jetpack-compose";
import { useMemo } from "react";
import { useTheme } from "../theme";
import { hostColorOverrides } from "../theme-map";

export type PocketHostProps = Omit<
  HostProps,
  "colorOverrides" | "colorScheme" | "seedColor" | "contrastLevel"
>;

export function PocketHost(props: PocketHostProps) {
  const { scheme, dark } = useTheme();
  const overrides = useMemo(() => hostColorOverrides(scheme), [scheme]);
  return (
    <Host
      {...props}
      colorScheme={dark ? "dark" : "light"}
      colorOverrides={overrides}
    />
  );
}

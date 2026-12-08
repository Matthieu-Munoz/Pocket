// The plain tooltip on long-press (system-components § Tooltips): Expo UI's
// `TooltipBox` with a `PlainTooltip`, anchored to the control's box and shown
// from the control's own long-press (Compose can't see the React Native
// touch). Text `bodySmall` `inverseOnSurface` on `inverseSurface`,
// `corner.extraSmall`, 200dp max (M3's plain tooltip defaults); it leaves
// 1.5 s after it shows. It repeats the control's label, which TalkBack
// already reads, so it is hidden from accessibility services. The Compose
// host is mounted on the first long-press only, so a list of rows with icon
// buttons doesn't hold a native host per button.
import {
  Box,
  Text as ComposeText,
  TooltipBox,
  type TooltipBoxRef,
} from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { plainTooltipLook } from "./icon-button";
import { PocketHost } from "./PocketHost";

/**
 * A plain tooltip for a control: put `tooltip` inside the control's box (it
 * fills it) and call `show` from the control's `onLongPress`.
 */
export function usePlainTooltip(label: string): {
  show: () => void;
  tooltip: React.ReactNode;
} {
  const theme = useTheme();
  const ref = useRef<TooltipBoxRef>(null);
  const [armed, setArmed] = useState(false);
  const [asks, setAsks] = useState(0);
  const look = plainTooltipLook(theme);
  const small = textStyle("bodySmall");
  const show = useCallback(() => {
    setArmed(true);
    setAsks((n) => n + 1);
  }, []);
  // Shown once the host exists (the first long-press mounts it).
  useEffect(() => {
    if (asks > 0) ref.current?.show().catch(() => {});
  }, [asks]);
  const tooltip = armed ? (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <PocketHost style={StyleSheet.absoluteFill}>
        <TooltipBox ref={ref} enableUserInput={false}>
          <TooltipBox.PlainTooltip
            containerColor={look.container}
            contentColor={look.content}
          >
            <ComposeText
              style={{
                fontFamily: small.fontFamily,
                fontSize: small.fontSize,
                lineHeight: small.lineHeight,
                letterSpacing: small.letterSpacing,
              }}
            >
              {label}
            </ComposeText>
          </TooltipBox.PlainTooltip>
          <Box modifiers={[fillMaxSize()]} />
        </TooltipBox>
      </PocketHost>
    </View>
  ) : null;
  return { show, tooltip };
}

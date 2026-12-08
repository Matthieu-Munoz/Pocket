// The plain tooltip on long-press (system-components § Tooltips): Expo UI's
// `TooltipBox` with a `PlainTooltip`, anchored to the control's box and shown
// from the control's own long-press (Compose can't see the React Native
// touch). Text `bodySmall` `inverseOnSurface` on `inverseSurface`,
// `corner.extraSmall`, 200dp max (M3's plain tooltip defaults); it leaves
// 1.5 s after it shows. It repeats the control's label, which TalkBack
// already reads, so it is hidden from accessibility services. The Compose
// host is mounted on the first long-press only, so a list of rows with icon
// buttons doesn't hold a native host per button. Before it shows, the label
// is measured and the anchor shifted so the tooltip stays on screen
// (tooltip-layout.ts).
import {
  Box,
  Text as ComposeText,
  TooltipBox,
  type TooltipBoxRef,
} from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import {
  type ComponentRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { plainTooltipLook } from "./icon-button";
import { PocketHost } from "./PocketHost";
import { plainTooltipWidth, tooltipShift } from "./tooltip-layout";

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
  const [textWidth, setTextWidth] = useState(0);
  const [shift, setShift] = useState(0);
  const [ready, setReady] = useState(0);
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const { width: windowWidth } = useWindowDimensions();
  const look = plainTooltipLook(theme);
  const small = textStyle("bodySmall");
  const show = useCallback(() => {
    setArmed(true);
    setAsks((n) => n + 1);
  }, []);
  // Once the host and the label are laid out (the first long-press mounts
  // them), place the anchor, then show on the next frame so Compose sees it.
  useEffect(() => {
    if (asks === 0 || textWidth === 0) return;
    anchor.current?.measureInWindow((x, _y, w) => {
      setShift(
        tooltipShift({
          anchorX: x,
          anchorWidth: w,
          tipWidth: plainTooltipWidth(textWidth),
          windowWidth,
        }),
      );
      setReady((n) => n + 1);
    });
  }, [asks, textWidth, windowWidth]);
  useEffect(() => {
    if (ready === 0) return;
    const frame = requestAnimationFrame(() => {
      ref.current?.show().catch(() => {});
    });
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  const tooltip = armed ? (
    <View
      ref={anchor}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      {/* The label's natural width, never seen. */}
      <View style={styles.measure}>
        <Text
          style={[small, styles.measured]}
          onLayout={(e) => setTextWidth(e.nativeEvent.layout.width)}
        >
          {label}
        </Text>
      </View>
      <PocketHost
        style={[StyleSheet.absoluteFill, { left: shift, right: -shift }]}
      >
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

const styles = StyleSheet.create({
  measure: { position: "absolute", width: 1000, opacity: 0 },
  measured: { alignSelf: "flex-start" },
});

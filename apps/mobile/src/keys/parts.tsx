// The keys screens' shared pieces: the page frame, paragraphs, the 12-word
// grid, the pairing code drawn as a QR (react-native-svg, one path) and the
// first sync's progress.

import {
  KEYS_COPY as C,
  percentText,
  qrMatrix,
  qrPath,
  shownWord,
  wordLabel,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { type ReactNode, useCallback, useRef } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { textStyle } from "@/ui/fonts";
import { Arrival, Arrive } from "@/ui/system/Arrive";
import { BottomBar } from "@/ui/system/BottomBar";
import { ProgressFill } from "@/ui/system/ProgressFill";
import { Screen, ScreenScrollView } from "@/ui/system/Screen";
import { useTheme } from "@/ui/theme";

/** Gives the first view it gets TalkBack's focus, a frame later (laid out). */
function useFocusOnce() {
  const done = useRef(false);
  return useCallback((view: HostInstance | null) => {
    if (!view || done.current) return;
    done.current = true;
    requestAnimationFrame(() =>
      AccessibilityInfo.sendAccessibilityEvent(view, "focus"),
    );
  }, []);
}

export function Page({
  title,
  heading,
  focusHeading = false,
  onBack,
  footer,
  children,
}: {
  /** The small top app bar's title, when the screen has a bar. */
  title?: string;
  /** The page's own headline (first run, the 12 words). */
  heading?: string;
  /** TalkBack starts on the headline, not on the bar's back button. */
  focusHeading?: boolean;
  onBack?: () => void;
  /** The pinned bottom bar: one full-width primary button (and a text one). */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const focusRef = useFocusOnce();
  // Taking TalkBack's focus as it opens, it is at its place from the first
  // frame: Android gives no focus to what is still transparent.
  const headline = heading ? (
    <Text
      ref={focusHeading ? focusRef : undefined}
      accessibilityRole="header"
      style={[textStyle("headlineSmall"), { color: colors.onSurface }]}
    >
      {heading}
    </Text>
  ) : null;
  return (
    <Screen title={title} onBack={onBack}>
      <ScreenScrollView contentContainerStyle={styles.content}>
        <Arrival ready={Boolean(heading || children)}>
          {focusHeading ? (
            headline
          ) : heading ? (
            <Arrive index={0}>{headline}</Arrive>
          ) : null}
          {children ? (
            <Arrive index={1} style={styles.body}>
              {children}
            </Arrive>
          ) : null}
        </Arrival>
      </ScreenScrollView>
      {footer ? <BottomBar>{footer}</BottomBar> : null}
    </Screen>
  );
}

export function Para({
  children,
  small = false,
  live = false,
}: {
  children: ReactNode;
  small?: boolean;
  /** Read out when it appears (a note after an action). */
  live?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityLiveRegion={live ? "polite" : undefined}
      style={[
        textStyle(small ? "bodySmall" : "bodyLarge"),
        { color: small ? colors.onSurfaceVariant : colors.onSurface },
      ]}
    >
      {children}
    </Text>
  );
}

/** The 12 words, numbered, in two columns (order down then across). */
export function WordGrid({ words }: { words: readonly string[] }) {
  const { colors } = useTheme();
  const half = Math.ceil(words.length / 2);
  const column = (from: number) =>
    words.slice(from, from + half).map((word, i) => {
      const n = from + i + 1;
      return (
        <View
          key={n}
          accessible
          accessibilityLabel={`${wordLabel(n)}, ${shownWord(word)}`}
          style={[
            styles.cell,
            { backgroundColor: colors.surfaceContainerHigh },
          ]}
        >
          <Text
            style={[
              textStyle("labelLarge"),
              styles.number,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {n}
          </Text>
          <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
            {shownWord(word)}
          </Text>
        </View>
      );
    });
  // Each column stays a view (`collapsable={false}`): flattened, Android
  // orders the cells by position and TalkBack read 1, 7, 2, 8…
  return (
    <View style={styles.grid}>
      <View collapsable={false} style={styles.column}>
        {column(0)}
      </View>
      <View collapsable={false} style={styles.column}>
        {column(half)}
      </View>
    </View>
  );
}

const QUIET = 3;

/** The pairing code as a QR, dark on the fixed tile in both themes. */
export function QrImage({ text, size = 240 }: { text: string; size?: number }) {
  const { colors } = useTheme();
  const matrix = qrMatrix(text);
  const side = matrix.size + QUIET * 2;
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.qr, { backgroundColor: colors.secondaryFixed }]}
    >
      <Svg
        width={size}
        height={size}
        viewBox={`${-QUIET} ${-QUIET} ${side} ${side}`}
      >
        <Rect
          x={-QUIET}
          y={-QUIET}
          width={side}
          height={side}
          fill={colors.secondaryFixed}
        />
        <Path d={qrPath(matrix)} fill={colors.onSecondaryFixed} />
      </Svg>
    </View>
  );
}

/**
 * _Récupération de tes données…_ with how far the first pull is (its
 * pages' `head`); no figure while the relay hasn't said (an older relay,
 * or a pull of one page).
 */
export function FirstSyncProgress({ progress }: { progress: number | null }) {
  const { colors } = useTheme();
  const percent = progress === null ? null : percentText(progress);
  const width = progress === null ? 0 : Math.floor(progress * 100);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={percent ? `${C.firstSync} ${percent}` : C.firstSync}
      accessibilityLiveRegion="polite"
      accessibilityValue={
        progress === null ? undefined : { min: 0, max: 100, now: width }
      }
      style={styles.progress}
    >
      <View style={styles.progressLine}>
        <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
          {C.firstSync}
        </Text>
        {percent ? (
          <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
            {percent}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.track,
          { backgroundColor: colors.surfaceContainerHighest },
        ]}
      >
        <ProgressFill percent={width} color={colors.primary} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[4] },
  body: { gap: space[4] },
  grid: { flexDirection: "row", gap: space[2] },
  column: { flex: 1, gap: space[2] },
  cell: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    borderRadius: space[2],
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  number: { minWidth: space[5] },
  qr: { alignSelf: "center", borderRadius: space[4], padding: space[2] },
  progress: { gap: space[3] },
  progressLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space[4],
  },
  track: { height: space[1], borderRadius: space[1], overflow: "hidden" },
});

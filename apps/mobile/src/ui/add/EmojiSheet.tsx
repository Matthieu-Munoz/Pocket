// The sheet _Émoji_ (add.md § The sheet Émoji; quick add § Emoji): a search
// field _Rechercher un émoji_ (by French keyword, `searchEmojis`), then
// _Aucun émoji_, then _Récents_ (the last 12 used) while the search is
// empty, then the set's grid (about 150) in 6 columns of 48dp cells, or
// _Aucun émoji pour « … »_ when nothing matches. Each cell is a radio spoken
// as the emoji itself (the owner's data, not copy) and drawn as its Fluent
// image; one tap picks and closes. The search isn't focused on opening: the
// grid is the usual way in, the keyboard comes when the field is tapped.
import { EXPENSE_EMOJIS, isExpenseEmoji, searchEmojis } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Emoji } from "../emoji/Emoji";
import { textStyle } from "../fonts";
import { Icon } from "../system/Icon";
import { SHEET_CHROME, sheetMaxHeight } from "../system/keyboard";
import { SearchField } from "../system/SearchField";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { ADD_COPY } from "./copy";
import { AddSheet } from "./sheets";

/** add.md: 6 columns of 48dp cells. */
export const EMOJI_COLUMNS = 6;

/** add.md: _Récents_ shows the last 12 used. */
export const RECENT_MAX = 12;

/**
 * The sheet's strings (09-content § Screen copy: Add), French typography
 * (R1): U+202F inside « ». They sit here, not in `copy.ts`, because this
 * file is the emoji lane's only one; they can move there with the Add's.
 */
export const EMOJI_SHEET_COPY = {
  search: "Rechercher un émoji",
  recent: "Récents",
  noneFor: (query: string) => `Aucun émoji pour « ${query} »`,
} as const;

/** The grid scrolls past this share of the window (200 % font, short phones). */
const SHARE = 0.6;

/**
 * What the sheet lists: _Récents_ (only with no search; the set's emojis,
 * each once, 12 at most, in the caller's order, newest first) and the grid
 * (the whole set, or the search's matches in set order).
 */
export function emojiSections(p: { query: string; recent: string[] }): {
  recent: string[];
  grid: string[];
} {
  const query = p.query.trim();
  if (query !== "") return { recent: [], grid: searchEmojis(query) };
  const recent: string[] = [];
  for (const emoji of p.recent) {
    if (recent.length === RECENT_MAX) break;
    if (isExpenseEmoji(emoji) && !recent.includes(emoji)) recent.push(emoji);
  }
  return { recent, grid: [...EXPENSE_EMOJIS] };
}

export function EmojiSheet({
  selected,
  recent = [],
  onPick,
  onClose,
}: {
  selected: string | null;
  /**
   * The last distinct emojis used, newest first (the caller's transactions).
   * Optional only until the two-step Add passes it; none, no _Récents_.
   */
  recent?: string[];
  onPick: (emoji: string | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  return (
    <AddSheet title={ADD_COPY.emojiTitle} onClose={onClose} long reveal={false}>
      {(close, sheet) => (
        <EmojiPicker
          selected={selected}
          recent={recent}
          query={query}
          onQuery={setQuery}
          keyboard={sheet.keyboard}
          onPick={(emoji) => {
            onPick(emoji);
            close();
          }}
        />
      )}
    </AddSheet>
  );
}

/** The sheet's content for a given search (the sheet holds the query). */
export function EmojiPicker({
  selected,
  recent,
  query,
  onQuery,
  onPick,
  keyboard = 0,
}: {
  selected: string | null;
  recent: string[];
  query: string;
  onQuery: (query: string) => void;
  onPick: (emoji: string | null) => void;
  /** The keyboard's height: with it up, the grid ends above it. */
  keyboard?: number;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const ripple = {
    color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
  };
  const sections = emojiSections({ query, recent });
  const none = selected === null;
  const usual = height * SHARE;
  const maxHeight =
    keyboard === 0
      ? usual
      : Math.min(
          usual,
          sheetMaxHeight({
            window: height,
            top: insets.top,
            bottom: insets.bottom,
            chrome: SHEET_CHROME,
            keyboard,
          }),
        );
  // `checkable`: the grid's cell; a recent one never shows as chosen, so the
  // radio group has one checked cell even when the choice is also recent.
  const cell = (emoji: string, checkable: boolean) => {
    const on = checkable && emoji === selected;
    return (
      <Pressable
        key={emoji}
        accessibilityRole="radio"
        accessibilityLabel={emoji}
        accessibilityState={{ checked: on }}
        android_ripple={{ ...ripple, borderless: true }}
        onPress={() => onPick(emoji)}
        style={styles.cell}
      >
        {/* The chosen one's circle sits inside: on Android the borderless
            ripple takes the pressable's own background, which then never
            draws (seen on the emulator). */}
        <View
          style={[
            styles.circle,
            on ? { backgroundColor: colors.secondaryContainer } : null,
          ]}
        >
          <Emoji emoji={emoji} size={size.icon} />
        </View>
      </Pressable>
    );
  };
  return (
    <View>
      <View style={styles.field}>
        <SearchField
          label={EMOJI_SHEET_COPY.search}
          value={query}
          onChange={onQuery}
          onClear={() => onQuery("")}
        />
      </View>
      <ScrollView
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        style={{ maxHeight }}
        accessibilityRole="radiogroup"
        accessibilityLabel={ADD_COPY.emojiTitle}
      >
        <Pressable
          accessibilityRole="radio"
          accessibilityLabel={ADD_COPY.noEmoji}
          accessibilityState={{ checked: none }}
          android_ripple={ripple}
          onPress={() => onPick(null)}
          style={[
            styles.none,
            none ? { backgroundColor: colors.secondaryContainer } : null,
          ]}
        >
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.noneLabel,
              {
                color: none ? colors.onSecondaryContainer : colors.onSurface,
              },
            ]}
          >
            {ADD_COPY.noEmoji}
          </Text>
          {none ? (
            <Icon
              name="check"
              size={size.iconDense}
              color={colors.onSecondaryContainer}
            />
          ) : null}
        </Pressable>
        {sections.recent.length > 0 ? (
          <>
            <Text
              accessibilityRole="header"
              style={[
                textStyle("titleSmall"),
                styles.header,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {EMOJI_SHEET_COPY.recent}
            </Text>
            <View testID="emoji-recent" style={styles.grid}>
              {sections.recent.map((e) => cell(e, false))}
            </View>
          </>
        ) : null}
        {sections.grid.length > 0 ? (
          <View testID="emoji-grid" style={styles.grid}>
            {sections.grid.map((e) => cell(e, true))}
          </View>
        ) : (
          <Text
            accessibilityLiveRegion="polite"
            style={[
              textStyle("bodyMedium"),
              styles.empty,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {EMOJI_SHEET_COPY.noneFor(query.trim())}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { paddingHorizontal: space[4], paddingBottom: space[2] },
  none: {
    minHeight: size.listOneLine,
    paddingHorizontal: space[6],
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
  },
  noneLabel: { flex: 1 },
  // Aligned with the grid's first cell.
  header: {
    width: EMOJI_COLUMNS * size.touchTarget,
    alignSelf: "center",
    paddingTop: space[2],
  },
  grid: {
    width: EMOJI_COLUMNS * size.touchTarget,
    alignSelf: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    paddingVertical: space[2],
  },
  cell: { width: size.touchTarget, height: size.touchTarget },
  circle: {
    width: size.touchTarget,
    height: size.touchTarget,
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: { paddingHorizontal: space[6], paddingVertical: space[4] },
});

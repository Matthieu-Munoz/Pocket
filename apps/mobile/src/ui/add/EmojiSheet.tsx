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
import { useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Emoji } from "../emoji/Emoji";
import { textStyle } from "../fonts";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { ScrollPress } from "../system/Pressable";
import { RingPressable } from "../system/RingPressable";
import { SearchField } from "../system/SearchField";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { ADD_COPY } from "./copy";
import { AddSheet } from "./sheets";

/** add.md: 6 columns of 48dp cells. */
export const EMOJI_COLUMNS = 6;

/** add.md: _Récents_ shows the last 12 used. */
export const RECENT_MAX = 12;

/** The sheet's strings: `ADD_COPY` (09-content § Screen copy: Add). */
export const EMOJI_SHEET_COPY = {
  search: ADD_COPY.emojiSearch,
  recent: ADD_COPY.emojiRecent,
  noneFor: ADD_COPY.emojiNoneFor,
} as const;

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
  title = ADD_COPY.emojiTitle,
  supporting,
  onLine,
  onPick,
  onClose,
}: {
  selected: string | null;
  /**
   * _Ligne…_ under the title, for a name in Add: what a hold on its row
   * also offers (LG-14). Opens once this sheet is gone.
   */
  onLine?: () => void;
  /** _Émoji_; _Sans nom_'s is _Émoji de cette dépense_ (D14.7). */
  title?: string;
  /** A line under the title: _Sans nom_'s says the emoji isn't kept. */
  supporting?: string;
  /**
   * The last distinct emojis used, newest first (`recentEmojis`); none, no
   * _Récents_.
   */
  recent?: string[];
  onPick: (emoji: string | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const { colors } = useTheme();
  const toLine = useRef(false);
  return (
    <AddSheet
      title={title}
      onClose={() => {
        onClose();
        if (toLine.current) onLine?.();
      }}
      long
      reveal={false}
      header={(close) => (
        <View style={styles.field}>
          {supporting ? (
            <Text
              style={[
                textStyle("bodyMedium"),
                styles.supporting,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {supporting}
            </Text>
          ) : null}
          {onLine ? (
            <Button
              variant="text"
              flush="start"
              label={ADD_COPY.lineButton}
              onPress={() => {
                toLine.current = true;
                close();
              }}
            />
          ) : null}
          <SearchField
            label={EMOJI_SHEET_COPY.search}
            value={query}
            onChange={setQuery}
            onClear={() => setQuery("")}
          />
        </View>
      )}
    >
      {(close, sheet) => (
        <EmojiPicker
          selected={selected}
          recent={recent}
          query={query}
          maxHeight={sheet.maxHeight}
          onPick={(emoji) => {
            onPick(emoji);
            close();
          }}
        />
      )}
    </AddSheet>
  );
}

/** What the sheet lists for a given search (the sheet holds the query). */
export function EmojiPicker({
  selected,
  recent,
  query,
  onPick,
  maxHeight,
}: {
  selected: string | null;
  recent: string[];
  query: string;
  onPick: (emoji: string | null) => void;
  /** What the sheet leaves the grid; it scrolls past that. */
  maxHeight: number;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const ripple = {
    color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
  };
  const sections = emojiSections({ query, recent });
  const none = selected === null;
  // `checkable`: the grid's cell; a recent one never shows as chosen, so the
  // radio group has one checked cell even when the choice is also recent.
  const cell = (emoji: string, checkable: boolean) => {
    const on = checkable && emoji === selected;
    return (
      <RingPressable
        key={emoji}
        ring={{ radius: corner.full }}
        accessibilityRole="radio"
        accessibilityLabel={emoji}
        accessibilityState={{ checked: on }}
        android_ripple={{ ...ripple, borderless: true }}
        onPress={() => {
          if (emoji !== selected) haptic("segmentTick");
          onPick(emoji);
        }}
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
      </RingPressable>
    );
  };
  return (
    <ScrollPress>
      <ScrollView
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        style={{ maxHeight }}
        accessibilityRole="radiogroup"
        accessibilityLabel={ADD_COPY.emojiTitle}
      >
        <RingPressable
          ring={{
            radius: corner.small,
            color: none ? colors.onSecondaryContainer : undefined,
            inside: true,
          }}
          accessibilityRole="radio"
          accessibilityLabel={ADD_COPY.noEmoji}
          accessibilityState={{ checked: none }}
          android_ripple={ripple}
          onPress={() => {
            if (!none) haptic("segmentTick");
            onPick(null);
          }}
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
        </RingPressable>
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
    </ScrollPress>
  );
}

const styles = StyleSheet.create({
  field: { paddingHorizontal: space[4], paddingBottom: space[2] },
  supporting: { paddingBottom: space[3] },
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

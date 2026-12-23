// Screen 2 of Add, _C’était quoi ?_ (add.md § Screen 2, § Virement, § Edit
// mode): ← and the amount at the top (back to screen 1), the search
// field (not focused on arrival), the rows, _Toutes les lignes_, the
// options row at the bottom. A row tap is the answer: it saves a new
// operation, it selects in an edit (the screen decides). Rows are two-line
// list items with separate emoji and save actions. A hold on a named row
// opens its menu, _Ligne…_ and _Changer l’émoji_ (LG-14; both also behind
// _Émoji_), and _Créer « … »_ has a trailing _Ligne…_;
// _Sans nom_'s avatar is its emoji button (D14.7).
// A transfer shows its ends instead of the search, and a full-width
// _Enregistrer_; an edit ends with _Enregistrer les modifications_.
import { ADD_NONAME_COPY, whatRowActions } from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { type ReactNode, useState } from "react";
import {
  type LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { ActivityAvatar } from "../activity/ActivityAvatar";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { OverTag } from "../pocket/Overspend";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { OverflowMenu } from "../system/OverflowMenu";
import { Pressable, ScrollPress } from "../system/Pressable";
import { RowMotion } from "../system/RowMotion";
import { SearchField } from "../system/SearchField";
import { SelectedLayer } from "../system/SelectedLayer";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { ADD_COPY } from "./copy";
import { type OptionChip, OptionsRow } from "./OptionsRow";
import type { WhatRow } from "./what-rows";

export type WhatStepProps = {
  /** The amount as it saves (_4,20 €_) and as TalkBack says it. */
  amount: string;
  amountSpoken: string;
  /** ←: back to screen 1 with the amount kept (an edit: leaves Add). */
  onBack: () => void;
  /** The amount: screen 1, to change it. */
  onAmount: () => void;
  /** The search, or a transfer's ends (`transfer`) in its place. */
  query: string;
  onQuery: (query: string) => void;
  /** The keyboard's action key: the first row. */
  onSubmitQuery: () => void;
  rows: WhatRow[];
  onRow: (row: WhatRow) => void;
  /** The emoji button, or a named row's menu, opens the sheet. */
  onEmoji: (row: WhatRow) => void;
  /** _Ligne…_ on a named row: _Toutes les lignes_, the pick saves with the name. */
  onLine: (row: WhatRow) => void;
  /** _Toutes les lignes_; null when there is no line to pick. */
  onAllLines: (() => void) | null;
  /** Lines under the amount (a pot payment, an error). */
  info?: ReactNode;
  /** A transfer: _De_, _Vers_ and the savings line's chip, instead of the search. */
  transfer?: ReactNode;
  options: OptionChip[];
  /** A transfer's _Enregistrer_, an edit's _Enregistrer les modifications_. */
  save: { label: string; onPress: () => void } | null;
  saving: boolean;
  bottomInset: number;
  /** The bottom panel's height (the options, the save): the snackbar sits above it. */
  onPanelLayout?: (e: LayoutChangeEvent) => void;
  /**
   * Room the shown snackbar takes over the rows: they scroll clear of it.
   * Once given it stays, whatever this says next (see `room`).
   */
  snackbarHeight?: number;
};

export function WhatStep(p: WhatStepProps) {
  const theme = useTheme();
  const { colors } = theme;
  // The most room given so far. Taken back when the snackbar goes, it would
  // move a list scrolled to its end in one jump (React Native clamps the
  // offset with no animation), and a row tap saves: the wrong line.
  const given = p.snackbarHeight ?? 0;
  const [room, setRoom] = useState(given);
  if (given > room) setRoom(given);
  return (
    <View style={styles.step}>
      <View style={styles.top}>
        <IconButton
          icon="arrow_back"
          label={ADD_COPY.back}
          onPress={p.onBack}
        />
        <Pressable
          onPress={p.onAmount}
          accessibilityRole="button"
          accessibilityLabel={p.amountSpoken}
          style={styles.amount}
          testID="what-amount"
        >
          <Text
            numberOfLines={1}
            style={[textStyle("titleLarge"), { color: colors.onSurface }]}
          >
            {widenSeparators(p.amount, textStyle("titleLarge"))}
          </Text>
        </Pressable>
      </View>
      {p.info}
      {p.transfer ? (
        <View style={styles.transfer}>{p.transfer}</View>
      ) : (
        <View style={styles.search}>
          <SearchField
            label={ADD_COPY.what}
            value={p.query}
            onChange={p.onQuery}
            onClear={() => p.onQuery("")}
            onSubmit={p.onSubmitQuery}
            testID="what-search"
          />
        </View>
      )}
      <ScrollPress>
        <ScrollView
          style={styles.list}
          contentContainerStyle={{ paddingBottom: room }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Each letter only fades rows in and out, those that stay taking
              their place at once: a tap here saves, so no row moves under
              the thumb. */}
          {p.transfer ? null : (
            <RowMotion scope="what" own={false}>
              {p.rows.map((row) => (
                <Row
                  key={row.key}
                  row={row}
                  disabled={p.saving}
                  onPress={() => p.onRow(row)}
                  onEmoji={
                    row.named || row.key === "none"
                      ? () => p.onEmoji(row)
                      : undefined
                  }
                  onLine={
                    row.key === "create" || (row.named && p.onAllLines !== null)
                      ? () => p.onLine(row)
                      : undefined
                  }
                />
              ))}
            </RowMotion>
          )}
          {p.transfer || p.onAllLines === null ? null : (
            <View style={styles.allLines}>
              <Button
                variant="text"
                flush="start"
                label={ADD_COPY.allLines}
                onPress={p.onAllLines}
                testID="what-all-lines"
              />
            </View>
          )}
        </ScrollView>
      </ScrollPress>
      <View onLayout={p.onPanelLayout} testID="what-panel">
        <View
          style={[
            styles.bottom,
            { paddingBottom: space[3] + (p.save ? 0 : p.bottomInset) },
          ]}
        >
          <OptionsRow chips={p.options} />
        </View>
        {p.save ? (
          <View
            style={[styles.save, { paddingBottom: space[4] + p.bottomInset }]}
          >
            <Button
              variant="primary"
              icon="check"
              label={p.save.label}
              onPress={p.save.onPress}
              loading={p.saving}
              fullWidth
              testID="what-save"
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** A hold with nothing to show: the release is no tap. */
const keepHold = () => {};

function Row({
  row,
  disabled,
  onPress,
  onEmoji,
  onLine,
}: {
  row: WhatRow;
  disabled: boolean;
  onPress: () => void;
  onEmoji?: () => void;
  onLine?: () => void;
}) {
  const theme = useTheme();
  const { colors, pocket } = theme;
  // Every row takes a hold, even with nothing to show: without a handler
  // React Native reads the release as a tap, and a tap here saves (AN-36).
  const [menu, setMenu] = useState(false);
  const does = { line: onLine, emoji: onEmoji };
  const actions = whatRowActions({
    named: row.named,
    anyLine: onLine !== undefined,
  });
  const onHold = actions.length > 0 ? () => setMenu(true) : undefined;
  // _Créer « … »_ shows its _Ligne…_; a known name's is in its menu.
  const lineButton = row.key === "create" ? onLine : undefined;
  // _Sans nom_'s avatar is its emoji button (D14.7, add.md § Sans nom):
  // its own 48dp target, and TalkBack's _Choisir l’émoji_ on the row.
  const avatarButton = row.key === "none" ? onEmoji : undefined;
  const textButton = avatarButton ? undefined : onEmoji;
  const pencil = row.trailing?.planned === true;
  // From 130 % font, what's left goes under the texts and nothing is cut
  // (font-scale.ts, as Plan's rows do).
  const { fontScale, width } = useWindowDimensions();
  const stacked =
    stacksAt(fontScale) || (lineButton !== undefined && width < 380);
  const trailing = row.trailing?.over ? (
    // Over its plan: the overspend tag, the swatch then _20 € de plus_
    // (round 2, item 7). Not spoken on its own: the row's label says it.
    <View style={stacked ? styles.tagStacked : null}>
      <OverTag text={row.trailing.text} swatch />
    </View>
  ) : row.trailing ? (
    <Text
      style={[
        textStyle("bodyMedium"),
        stacked ? null : styles.trailing,
        { color: pencil ? pocket.pencil : colors.onSurfaceVariant },
      ]}
    >
      {widenSeparators(row.trailing.text, textStyle("bodyMedium"))}
    </Text>
  ) : null;
  return (
    <View style={styles.row}>
      <SelectedLayer
        on={row.selected}
        style={{ backgroundColor: colors.secondaryContainer }}
      />
      {avatarButton ? (
        <Pressable
          onPress={disabled ? undefined : avatarButton}
          accessibilityRole="button"
          accessibilityLabel={ADD_NONAME_COPY.emojiButton}
          accessibilityState={{ disabled }}
          android_ripple={{
            color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
            borderless: true,
          }}
          style={styles.avatarButton}
          testID={`what-avatar-${row.key}`}
        >
          <ActivityAvatar avatar={row.avatar} glyph="add_reaction" />
        </Pressable>
      ) : null}
      <Pressable
        onPress={disabled ? undefined : onPress}
        onLongPress={disabled ? undefined : (onHold ?? keepHold)}
        accessible
        accessibilityRole="button"
        accessibilityLabel={row.spoken}
        accessibilityState={{ selected: row.selected, busy: disabled }}
        accessibilityActions={
          onHold
            ? [
                { name: "activate" },
                ...actions.map((a) => ({ name: a.key, label: a.label })),
              ]
            : avatarButton
              ? [
                  { name: "activate" },
                  { name: "emoji", label: ADD_NONAME_COPY.chooseAction },
                ]
              : undefined
        }
        onAccessibilityAction={(e) => {
          if (disabled) return;
          const action = e.nativeEvent.actionName;
          if (action === "line" || action === "emoji") does[action]?.();
          else onPress();
        }}
        android_ripple={{
          color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
        }}
        style={[styles.rowMain, avatarButton ? styles.afterAvatar : null]}
        testID={`what-row-${row.key}`}
      >
        {avatarButton ? null : <ActivityAvatar avatar={row.avatar} />}
        <View style={styles.texts}>
          <Text
            numberOfLines={stacked ? undefined : 1}
            style={[
              textStyle("bodyLarge"),
              {
                color: row.selected
                  ? colors.onSecondaryContainer
                  : colors.onSurface,
              },
            ]}
          >
            {row.title}
          </Text>
          {row.subtitle ? (
            <Text
              numberOfLines={stacked ? undefined : 2}
              style={[
                textStyle("bodyMedium"),
                { color: colors.onSurfaceVariant },
              ]}
            >
              {row.subtitle}
            </Text>
          ) : null}
          {stacked ? trailing : null}
        </View>
        {stacked ? null : trailing}
        {row.selected ? (
          <Icon
            name="check"
            size={size.iconDense}
            color={colors.onSecondaryContainer}
          />
        ) : null}
      </Pressable>
      {textButton ? (
        <View style={stacked ? null : styles.actions}>
          <Button
            variant="text"
            label={ADD_COPY.emojiTitle}
            accessibilityLabel={`${ADD_COPY.emojiTitle}, ${row.title}`}
            onPress={textButton}
            disabled={disabled}
            testID={`what-emoji-${row.key}`}
          />
          {lineButton ? (
            <Button
              variant="text"
              label={ADD_COPY.lineButton}
              onPress={lineButton}
              disabled={disabled}
              testID="what-create-line"
            />
          ) : null}
        </View>
      ) : null}
      {menu ? (
        <OverflowMenu
          open
          onClose={() => setMenu(false)}
          groups={[
            actions.map((a) => ({
              label: a.label,
              onPress: () => does[a.key]?.(),
            })),
          ]}
          anchor={styles.menu}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  step: { flex: 1 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space[1],
    gap: space[1],
  },
  amount: {
    minHeight: size.touchTarget,
    justifyContent: "center",
    paddingHorizontal: space[2],
    flexShrink: 1,
  },
  search: { paddingHorizontal: space[4], paddingVertical: space[2] },
  transfer: {
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    gap: space[2],
  },
  list: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center" },
  // Under the row held, where its words start.
  menu: { top: "100%", start: space[4], end: space[4] },
  rowMain: {
    flex: 1,
    minHeight: size.listOneLine,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
  },
  texts: { flex: 1 },
  trailing: { flexShrink: 0, textAlign: "right" },
  // Under the texts at 130 % font and up: the tag keeps its own width.
  tagStacked: { alignItems: "flex-start", marginTop: space.half },
  actions: { flexDirection: "row" },
  // _Sans nom_'s avatar button: 48dp, the 40dp circle where the row draws
  // it (space.4 in), the texts where they always start.
  avatarButton: {
    width: size.touchTarget,
    height: size.touchTarget,
    marginStart: space[4] - (size.touchTarget - size.avatar) / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  afterAvatar: {
    paddingStart: space[4] - (size.touchTarget - size.avatar) / 2,
  },
  allLines: { paddingHorizontal: space[4], paddingVertical: space[1] },
  bottom: { paddingTop: space[2] },
  save: { paddingHorizontal: space[4] },
});

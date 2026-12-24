// Add's native containers (system-components § Bottom sheets, § Dialogs):
// Expo UI's ModalBottomSheet holding React Native content (the Pocket
// controls), `surfaceContainerLow`, title in `headlineSmall`; and the
// _Abandonner les modifications ?_ AlertDialog with its own text buttons.

import {
  ModalBottomSheet,
  type ModalBottomSheetRef,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import {
  ACCOUNTS_COPY,
  type AccountWithBalance,
  countsForMonths,
  type Id,
  type IsoDate,
  type LikelyLine,
  type MonthKey,
  spokenMoney,
  tagSuggestions,
  UNDATED_COPY,
} from "@pocket/shared";
import { elevation, motion, size, space } from "@pocket/tokens";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type HostInstance,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { GroupAvatar } from "../pocket/GroupAvatar";
import { MoneyText } from "../pocket/MoneyText";
import { closeAfter } from "../settle";
import { Button } from "../system/Button";
import { Chip } from "../system/Chip";
import { DateDialog } from "../system/DateField";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { InfoSheet } from "../system/InfoSheet";
import {
  infoSheetCap,
  SHEET_BOTTOM,
  sheetExpandsFor,
  sheetWidth,
} from "../system/keyboard";
import { NotesField } from "../system/NotesField";
import { PocketHost } from "../system/PocketHost";
import { Pressable, ScrollPress } from "../system/Pressable";
import type { PocketTone } from "../system/pocket-shape";
import { Reveal } from "../system/Reveal";
import { RowMotion } from "../system/RowMotion";
import { useSheetKeyboard } from "../system/Screen";
import { SearchField } from "../system/SearchField";
import { SelectedLayer } from "../system/SelectedLayer";
import { SelectField } from "../system/SelectField";
import { Switch } from "../system/Switch";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { opensWhole, rowsAround, useChosenInView } from "./chosen-line";
import { ADD_COPY } from "./copy";
import { type PickerSection, withTypedTag } from "./lines";
import { PotAvatar } from "./PotAvatar";
import type { PotChoice } from "./pot-payment";

type SheetProps = {
  title: string;
  /** Pinned under the title: the search field. */
  header?: ReactNode | ((close: () => void) => ReactNode);
  /** Pinned under the content, in view above the keyboard too: _Terminé_. */
  footer?: (close: () => void) => ReactNode;
  onClose: () => void;
  /** Long lists open at half height; short pickers and forms skip it. */
  long?: boolean;
  /**
   * Scroll the focused field into view once the keyboard is up: off where
   * the field sits above the scroll area (the line search).
   */
  reveal?: boolean;
  /**
   * A field in it focuses itself as it opens (`autoFocus`): its keyboard
   * comes up once the sheet is open.
   */
  autoFocused?: boolean;
  /** The scroll area: `sheet` is what its scroll view takes. */
  children: (close: () => void, sheet: SheetScroll) => ReactNode;
};

/** What a sheet's scroll view takes; the handlers when a field is in it. */
export type SheetScroll = Pick<
  ReturnType<typeof useSheetKeyboard>,
  "ref" | "onLayout" | "onScrollBeginDrag"
> & {
  /** What the measured title and footer leave it, above the keyboard. */
  maxHeight: number;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
};

/**
 * Brings the keyboard up for the field that has focus, if one has: it
 * focuses again, and the fields, which that scrolls while the sheet opens,
 * go back to where they were.
 */
export function refocusInPlace(p: {
  field: { blur: () => void; focus: () => void } | null | undefined;
  offset: number;
  scrollTo: (y: number) => void;
}): void {
  if (!p.field) return;
  p.field.blur();
  p.field.focus();
  p.scrollTo(p.offset);
}

/**
 * Calls `raise` every `every` ms until `up()` (the keyboard is up), at most
 * `tries` times. Returns the cancel.
 */
export function raiseUntilUp(p: {
  raise: () => void;
  up: () => boolean;
  every: number;
  tries: number;
}): () => void {
  let left = p.tries;
  const id = setInterval(() => {
    if (p.up() || left <= 0) {
      clearInterval(id);
      return;
    }
    left -= 1;
    p.raise();
  }, p.every);
  return () => clearInterval(id);
}

/**
 * A modal bottom sheet titled by its trigger, with Pocket content. The title,
 * what is under it and the footer stay in view; they are measured (they grow
 * with the text size) and the content scrolls in what they leave.
 */
export function AddSheet({
  title,
  header,
  footer,
  onClose,
  long = false,
  reveal = true,
  autoFocused = false,
  children,
}: SheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const ref = useRef<ModalBottomSheetRef>(null);
  const sheet = useSheetKeyboard({ reveal });
  const [titleHeight, setTitleHeight] = useState(0);
  const [footerHeight, setFooterHeight] = useState(0);
  // A field focused as the sheet mounts is focused before the sheet's own
  // window has focus, and Android drops its keyboard request: the field
  // asks again until the keyboard is up (a couple of seconds at most: a busy
  // phone took five asks to open the sheet's window).
  const offset = useRef(0);
  const { ref: scroller, up } = sheet;
  useEffect(() => {
    if (!autoFocused) return;
    return raiseUntilUp({
      raise: () =>
        refocusInPlace({
          field: TextInput.State.currentlyFocusedInput(),
          offset: offset.current,
          scrollTo: (y) => scroller.current?.scrollTo({ y, animated: false }),
        }),
      up: () => up.current,
      every: 150,
      tries: 16,
    });
  }, [autoFocused, scroller, up]);
  const scroll: SheetScroll = {
    ref: scroller,
    onLayout: sheet.onLayout,
    onScrollBeginDrag: sheet.onScrollBeginDrag,
    onScroll: (e) => {
      offset.current = e.nativeEvent.contentOffset.y;
      sheet.onScroll();
    },
    maxHeight: infoSheetCap({
      window: height,
      top: insets.top,
      bottom: insets.bottom,
      title: titleHeight,
      footer: footer ? footerHeight : null,
      keyboard: sheet.keyboard,
    }),
  };
  // A long sheet resting half open expands for the keyboard.
  const expand = sheetExpandsFor({ partial: long, keyboard: sheet.keyboard });
  useEffect(() => {
    if (expand) ref.current?.expand().catch(() => {});
  }, [expand]);
  // Close even if the slide out fails.
  const close = () => {
    const sheet = ref.current;
    closeAfter(sheet ? () => sheet.hide() : undefined, onClose);
  };
  return (
    <ScrollPress on={false}>
      <PocketHost style={styles.host}>
        <ModalBottomSheet
          ref={ref}
          onDismissRequest={onClose}
          skipPartiallyExpanded={!long}
          containerColor={theme.colors.surfaceContainerLow}
          scrimColor={withOpacity(theme.colors.scrim, elevation.scrimOpacity)}
        >
          {/* The sheet's width, the content's height (as the other sheets):
            matching both axes sized the content to its widest child. */}
          <RNHostView matchContents={{ vertical: true }}>
            <View style={[styles.sheet, { width: sheetWidth(width) }]}>
              <View
                onLayout={(e) => setTitleHeight(e.nativeEvent.layout.height)}
              >
                <Text
                  accessibilityRole="header"
                  style={[
                    textStyle("headlineSmall"),
                    styles.title,
                    { color: theme.colors.onSurface },
                  ]}
                >
                  {title}
                </Text>
                {typeof header === "function" ? header(close) : header}
              </View>
              {children(close, scroll)}
              {footer ? (
                <View
                  onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
                  style={styles.footer}
                >
                  {footer(close)}
                </View>
              ) : null}
            </View>
          </RNHostView>
        </ModalBottomSheet>
      </PocketHost>
    </ScrollPress>
  );
}

/**
 * Another choice than the one that was on (06-motion § Haptics). The line
 * list doesn't: its pick saves a new operation, which confirms, and an
 * edit's screen ticks itself.
 */
function tickOn(changed: boolean) {
  if (changed) haptic("segmentTick");
}

/**
 * A row in a picker sheet; the chosen one carries `check`. The label wraps,
 * never clamped (owner round 3, item 2); from 130 % its amount goes under it,
 * as a pot's does.
 */
function PickRow({
  label,
  selected,
  onPress,
  leading,
  trailing,
  box,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Its place in the list (`useChosenInView`). */
  box?: { ref: RefObject<HostInstance | null>; onLayout: () => void };
}) {
  const theme = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  return (
    // Under the row, so its ripple still shows on the chosen one.
    <View {...box}>
      <SelectedLayer
        on={selected}
        style={{ backgroundColor: theme.colors.secondaryContainer }}
      />
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        android_ripple={{
          color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
        }}
        style={styles.row}
      >
        {leading}
        <View style={styles.rowLabel}>
          <Text
            style={[
              textStyle("bodyLarge"),
              {
                color: selected
                  ? theme.colors.onSecondaryContainer
                  : theme.colors.onSurface,
              },
            ]}
          >
            {label}
          </Text>
          {stacked ? trailing : null}
        </View>
        {stacked ? null : trailing}
        {selected ? (
          <Icon
            name="check"
            size={size.iconDense}
            color={theme.colors.onSecondaryContainer}
          />
        ) : null}
      </Pressable>
    </View>
  );
}

/** _Compte_: the open accounts with their balance; closes on selection. */
export function AccountPickerSheet({
  accounts,
  selectedId,
  onPick,
  onClose,
}: {
  accounts: AccountWithBalance[];
  selectedId: Id | null;
  onPick: (id: Id) => void;
  onClose: () => void;
}) {
  return (
    <InfoSheet title={ADD_COPY.account} onClose={onClose}>
      {(close) =>
        accounts.map((a) => (
          <PickRow
            key={a.id}
            label={a.name}
            selected={a.id === selectedId}
            trailing={
              <MoneyText cents={a.balance} kind="real" amountStyle="small" />
            }
            onPress={() => {
              tickOn(a.id !== selectedId);
              onPick(a.id);
              close();
            }}
          />
        ))
      }
    </InfoSheet>
  );
}

/**
 * A pot in the picker: its avatar, its name, what it can still cover (an
 * empty one disabled). The name wraps between words, never clamped; from
 * 130 % (`stacksAt`, as Comptes' rows) the amount goes under it so the name
 * has the row's width (10-accessibility § Text size and zoom).
 */
export type PotRowItem = PotChoice & { tone: PocketTone };

function PotPickRow({
  pot,
  selected,
  onPress,
}: {
  pot: PotRowItem;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = stacksAt(fontScale);
  const muted = theme.colors.onSurfaceVariant;
  const amount = pot.disabled ? null : (
    <MoneyText cents={pot.available} kind="real" amountStyle="small" />
  );
  const spoken = pot.disabled
    ? `${pot.name}, ${ACCOUNTS_COPY.potEmpty}`
    : `${pot.name}, ${spokenMoney(pot.available)}`;
  return (
    // Under the row, so its ripple still shows on the chosen one.
    <View>
      <SelectedLayer
        on={selected}
        style={{ backgroundColor: theme.colors.secondaryContainer }}
      />
      <Pressable
        onPress={pot.disabled ? undefined : onPress}
        disabled={pot.disabled}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityState={{ selected, disabled: pot.disabled }}
        android_ripple={{
          color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
        }}
        style={[
          styles.potRow,
          pot.disabled ? { opacity: motion.stateLayer.disabledContent } : null,
        ]}
      >
        <PotAvatar tone={pot.tone} size="row" />
        <View style={styles.rowLabel}>
          <Text
            style={[
              textStyle("bodyLarge"),
              {
                color: selected
                  ? theme.colors.onSecondaryContainer
                  : theme.colors.onSurface,
              },
            ]}
          >
            {pot.name}
          </Text>
          {pot.supporting ? (
            <Text style={[textStyle("bodyMedium"), { color: muted }]}>
              {pot.supporting}
            </Text>
          ) : null}
          {stacked ? amount : null}
        </View>
        {stacked ? null : amount}
        {selected ? (
          <Icon
            name="check"
            size={size.iconDense}
            color={theme.colors.onSecondaryContainer}
          />
        ) : null}
      </Pressable>
    </View>
  );
}

/** The pots, for the sheet and the options sheet. */
function PotRows({
  pots,
  selectedId,
  onPick,
}: {
  pots: PotRowItem[];
  selectedId: Id | null;
  onPick: (id: Id) => void;
}) {
  return (
    <View>
      {pots.map((p) => (
        <PotPickRow
          key={p.id}
          pot={p}
          selected={p.id === selectedId}
          onPress={() => {
            tickOn(p.id !== selectedId);
            onPick(p.id);
          }}
        />
      ))}
    </View>
  );
}

/** _Payé avec une poche…_: the pots with what they can still cover; closes on a choice. */
export function PotPickerSheet({
  pots,
  selectedId,
  onPick,
  onClose,
}: {
  pots: PotRowItem[];
  selectedId: Id | null;
  onPick: (id: Id) => void;
  onClose: () => void;
}) {
  return (
    <InfoSheet title={ADD_COPY.payWithPot} onClose={onClose}>
      {(close) => (
        <PotRows
          pots={pots}
          selectedId={selectedId}
          onPick={(id) => {
            onPick(id);
            close();
          }}
        />
      )}
    </InfoSheet>
  );
}

/** _Date_: _Aujourd’hui_, _Hier_, _Autre date…_ (the native date picker, no future day). */
export function DateSheet({
  value,
  today,
  yesterday,
  onPlanAhead,
  onPick,
  onClose,
}: {
  value: IsoDate;
  today: IsoDate;
  yesterday: IsoDate;
  /** No day to come is offered: the purchase is planned instead. */
  onPlanAhead?: (() => void) | null;
  onPick: (date: IsoDate) => void;
  onClose: () => void;
}) {
  const [other, setOther] = useState(false);
  return (
    <InfoSheet title={ADD_COPY.date} onClose={onClose}>
      {(close) => (
        <>
          <PickRow
            label={ADD_COPY.today}
            selected={value === today}
            onPress={() => {
              tickOn(value !== today);
              onPick(today);
              close();
            }}
          />
          <PickRow
            label={ADD_COPY.yesterday}
            selected={value === yesterday}
            onPress={() => {
              tickOn(value !== yesterday);
              onPick(yesterday);
              close();
            }}
          />
          <PickRow
            label={ADD_COPY.otherDate}
            selected={value !== today && value !== yesterday}
            onPress={() => setOther(true)}
          />
          {onPlanAhead ? (
            <PickRow
              label={UNDATED_COPY.planAhead}
              selected={false}
              onPress={() =>
                close(() => {
                  onClose();
                  onPlanAhead();
                })
              }
            />
          ) : null}
          {other ? (
            <DateDialog
              value={value}
              max={today}
              onDismiss={() => setOther(false)}
              onConfirm={(date) => {
                setOther(false);
                onPick(date);
                close();
              }}
            />
          ) : null}
        </>
      )}
    </InfoSheet>
  );
}

/**
 * _Toutes les lignes_: search, _Hors plan_ first, lines by group in plan
 * order, then the line that isn't there (`create`, patterns § Pickers).
 * Opens on the line chosen now, checked and in view.
 */
export function LinePickerSheet({
  sections,
  query,
  onQuery,
  selectedId,
  create = null,
  onPick,
  onClose,
}: {
  sections: PickerSection[];
  /**
   * _Nouvelle ligne…_, or _Créer la ligne « … »_; null: not offered. Its
   * form opens once this sheet is gone (never a sheet in a sheet).
   */
  create?: { label: string; onPress: () => void } | null;
  query: string;
  onQuery: (q: string) => void;
  selectedId: Id | null;
  onPick: (chip: LikelyLine | null) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const making = useRef<(() => void) | null>(null);
  const { height: window, fontScale } = useWindowDimensions();
  // As it opens: typing filters the rows, the sheet stays as it is.
  const [whole] = useState(() =>
    opensWhole({ around: rowsAround(sections, selectedId), window, fontScale }),
  );
  const list = useRef<ScrollViewInstance>(null);
  const chosen = useChosenInView(list);
  const type = (next: string) => {
    chosen.leave();
    onQuery(next);
  };
  const count = sections.reduce((n, s) => n + s.rows.length, 0);
  return (
    <AddSheet
      title={ADD_COPY.allLines}
      onClose={() => {
        onClose();
        making.current?.();
      }}
      long={!whole}
      reveal={false}
      header={
        <>
          <View style={styles.field}>
            <SearchField
              label={ADD_COPY.searchLine}
              value={query}
              onChange={type}
              onClear={() => type("")}
            />
          </View>
          <Text accessibilityLiveRegion="polite" style={styles.hidden}>
            {query ? ADD_COPY.lineCount(count) : ""}
          </Text>
        </>
      }
    >
      {(close, { maxHeight }) => (
        <ScrollPress>
          <ScrollView
            ref={list}
            {...chosen.list}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight }}
          >
            <RowMotion scope="lines" own={false}>
              {query === "" ? (
                <PickRow
                  key="unplanned"
                  label={ADD_COPY.unplanned}
                  selected={selectedId === null}
                  leading={
                    <Icon
                      name="block"
                      size={size.iconInline}
                      color={theme.colors.onSurfaceVariant}
                    />
                  }
                  onPress={() => {
                    onPick(null);
                    close();
                  }}
                />
              ) : null}
              {sections.length === 0 ? (
                <Text
                  key="none"
                  style={[
                    textStyle("bodyMedium"),
                    styles.empty,
                    { color: theme.colors.onSurfaceVariant },
                  ]}
                >
                  {ADD_COPY.noLineFor(query)}
                </Text>
              ) : null}
              {sections.map((section) => (
                <View key={section.group.id}>
                  <View style={styles.groupHeader} accessibilityRole="header">
                    <GroupAvatar group={section.group} size="chip" />
                    <Text
                      style={[
                        textStyle("titleSmall"),
                        styles.rowLabel,
                        { color: theme.colors.onSurface },
                      ]}
                    >
                      {section.group.name}
                    </Text>
                  </View>
                  <RowMotion scope="lines" own={false}>
                    {section.rows.map((row) => (
                      <PickRow
                        key={row.line.id}
                        label={row.line.name}
                        selected={row.line.id === selectedId}
                        box={
                          row.line.id === selectedId ? chosen.row : undefined
                        }
                        trailing={
                          <MoneyText
                            cents={row.planned}
                            kind="planned"
                            amountStyle="small"
                          />
                        }
                        onPress={() => {
                          onPick(row);
                          close();
                        }}
                      />
                    ))}
                  </RowMotion>
                </View>
              ))}
              {create ? (
                <PickRow
                  key="create"
                  label={create.label}
                  selected={false}
                  leading={
                    <Icon
                      name="add"
                      size={size.iconInline}
                      color={theme.colors.onSurfaceVariant}
                    />
                  }
                  onPress={() => {
                    making.current = create.onPress;
                    close();
                  }}
                />
              ) : null}
            </RowMotion>
          </ScrollView>
        </ScrollPress>
      )}
    </AddSheet>
  );
}

/** _Plus d’options_: description, tags, refund, counts-for. Applies as it goes. */
export function OptionsSheet({
  description,
  onDescription,
  tags,
  onTags,
  recentTags,
  refund,
  onRefund,
  countsFor,
  currentMonth,
  countsForChoices,
  closedMonths,
  onCountsFor,
  pot,
  focus,
  onClose,
}: {
  description: string;
  onDescription: (text: string) => void;
  tags: string[];
  /** A change of the tags, not a new list: two can come before a render. */
  onTags: (change: (tags: string[]) => string[]) => void;
  recentTags: string[];
  /** Expense mode only. */
  refund: boolean | null;
  onRefund: () => void;
  /**
   * _Payé avec une poche…_ (expense mode, at least one pot): the switch, then
   * the pots. `locked`: its repay is done, the pot can't change.
   */
  pot: {
    pots: PotRowItem[];
    selectedId: Id | null;
    locked: boolean;
    onPick: (id: Id | null) => void;
  } | null;
  countsFor: MonthKey;
  currentMonth: MonthKey;
  countsForChoices: MonthKey[];
  /** The closed ones among them, which say so. */
  closedMonths: readonly MonthKey[];
  onCountsFor: (month: MonthKey) => void;
  focus: "description" | "tags" | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [draftTag, setDraftTag] = useState("");
  // The switch on with no pot picked yet shows the pots to pick from.
  const [potOpen, setPotOpen] = useState(pot?.selectedId != null);
  const addTag = (name: string) => {
    onTags((all) => withTypedTag(all, name));
    setDraftTag("");
  };
  // Dismissed (scrim, drag, back) with a tag typed but not submitted: it's
  // added, as _Terminé_ does.
  const finish = () => {
    addTag(draftTag);
    onClose();
  };
  // Nothing typed, the recent ones; then every tag that holds it (LG-23).
  const suggestions = tagSuggestions(recentTags, tags, draftTag, 6);
  return (
    <AddSheet
      title={ADD_COPY.moreOptions}
      onClose={finish}
      autoFocused={focus !== null}
      footer={(close) => (
        <Button
          variant="primary"
          fullWidth
          label={ADD_COPY.done}
          // Closing adds a tag typed but not submitted (`finish`).
          onPress={close}
        />
      )}
    >
      {(_close, sheet) => (
        <ScrollPress>
          <ScrollView
            ref={sheet.ref}
            testID="options-fields"
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            onScroll={sheet.onScroll}
            onLayout={sheet.onLayout}
            onScrollBeginDrag={sheet.onScrollBeginDrag}
            scrollEventThrottle={16}
            style={{ maxHeight: sheet.maxHeight }}
            contentContainerStyle={styles.form}
          >
            {/* The notes field (pocket-controls § Text field family): the
                placeholder and the text wrap at any font size. */}
            <NotesField
              label={ADD_COPY.description}
              value={description}
              onChange={onDescription}
              placeholder={ADD_COPY.descriptionPlaceholder}
              autoFocus={focus === "description"}
              maxLength={200}
            />
            <View style={styles.tags}>
              <RowMotion scope="tags" own={false}>
                {tags.map((t) => (
                  <Chip
                    key={t}
                    label={t}
                    wrap
                    onRemove={() => onTags((all) => all.filter((x) => x !== t))}
                  />
                ))}
              </RowMotion>
            </View>
            <TextField
              label={ADD_COPY.tags}
              value={draftTag}
              onChangeText={setDraftTag}
              onSubmit={addTag}
              placeholder={ADD_COPY.tagPlaceholder}
              autoFocus={focus === "tags"}
              maxLength={60}
            />
            <Reveal open={suggestions.length > 0} gap={space[4]}>
              <View style={styles.tags}>
                <RowMotion scope="suggestions" own={false}>
                  {suggestions.map((t) => (
                    <Chip
                      key={t}
                      label={t}
                      wrap
                      leading={
                        <Icon
                          name="sell"
                          size={size.iconInline}
                          color={theme.colors.onSurfaceVariant}
                        />
                      }
                      onPress={() => addTag(t)}
                    />
                  ))}
                </RowMotion>
              </View>
            </Reveal>
            {/* Edge to edge, so what opens isn't cut at the form's padding. */}
            {pot || refund !== null ? (
              <View style={styles.bleed}>
                <Reveal open={pot !== null && !refund} gap={space[4]}>
                  {pot ? (
                    <View style={styles.section}>
                      <View style={styles.inset}>
                        <Switch
                          label={ADD_COPY.payWithPot}
                          checked={potOpen || pot.selectedId !== null}
                          disabled={pot.locked}
                          onChange={(on) => {
                            setPotOpen(on);
                            if (!on) pot.onPick(null);
                          }}
                        />
                      </View>
                      <Reveal
                        open={potOpen || pot.selectedId !== null}
                        gap={space[4]}
                      >
                        <PotRows
                          pots={
                            pot.locked
                              ? pot.pots.filter((p) => p.id === pot.selectedId)
                              : pot.pots
                          }
                          selectedId={pot.selectedId}
                          onPick={(id) => {
                            if (!pot.locked) pot.onPick(id);
                          }}
                        />
                      </Reveal>
                    </View>
                  ) : null}
                </Reveal>
                {refund !== null ? (
                  <View style={styles.inset}>
                    <Switch
                      label={ADD_COPY.refund}
                      checked={refund}
                      disabled={pot?.locked === true && pot.selectedId !== null}
                      onChange={onRefund}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
            <SelectField
              label={ADD_COPY.countsForLabel}
              monthAnchor={currentMonth}
              value={countsFor}
              options={countsForMonths(
                countsForChoices,
                closedMonths,
                ADD_COPY.countsFor,
              )}
              onChange={(m) => onCountsFor(m as MonthKey)}
            />
          </ScrollView>
        </ScrollPress>
      )}
    </AddSheet>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", width: 1, height: 1 },
  sheet: { paddingBottom: SHEET_BOTTOM },
  title: { paddingHorizontal: space[6], paddingBottom: space[4] },
  row: {
    minHeight: size.listOneLine,
    paddingHorizontal: space[6],
    paddingVertical: space[2],
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
  },
  rowLabel: { flex: 1 },
  potRow: {
    minHeight: size.listTwoLine,
    paddingHorizontal: space[6],
    paddingVertical: space[2],
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
  },
  section: { gap: space[4] },
  bleed: { marginHorizontal: -space[4], gap: space[4] },
  inset: { paddingHorizontal: space[4] },
  field: { paddingHorizontal: space[4], paddingBottom: space[2] },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingHorizontal: space[6],
    paddingTop: space[4],
    paddingBottom: space[2],
  },
  empty: { paddingHorizontal: space[6], paddingVertical: space[4] },
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0 },
  form: { paddingHorizontal: space[4], gap: space[4] },
  footer: { paddingHorizontal: space[4], paddingTop: space[4] },
  tags: { flexDirection: "row", flexWrap: "wrap", columnGap: space[2] },
});

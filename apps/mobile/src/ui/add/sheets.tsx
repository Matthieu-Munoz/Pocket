// Add's native containers (system-components § Bottom sheets, § Dialogs):
// Expo UI's ModalBottomSheet holding React Native content (the Pocket
// controls), `surfaceContainerLow`, title in `headlineSmall`; and the
// _Abandonner les modifications ?_ AlertDialog with its own text buttons.
import {
  AlertDialog,
  Text as ComposeText,
  ModalBottomSheet,
  type ModalBottomSheetRef,
  RNHostView,
  TextButton,
} from "@expo/ui/jetpack-compose";
import type {
  AccountWithBalance,
  Id,
  IsoDate,
  LikelyLine,
  MonthKey,
} from "@pocket/shared";
import { elevation, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { textStyle } from "../fonts";
import { GroupAvatar } from "../plan/GroupAvatar";
import { MoneyText } from "../pocket/MoneyText";
import { closeAfter } from "../settle";
import { Button } from "../system/Button";
import { Chip } from "../system/Chip";
import { DateField } from "../system/DateField";
import { Icon } from "../system/Icon";
import { PocketHost } from "../system/PocketHost";
import { SearchField } from "../system/SearchField";
import { SelectField } from "../system/SelectField";
import { Switch } from "../system/Switch";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { ADD_COPY } from "./copy";
import { type PickerSection, withTypedTag } from "./lines";

type SheetProps = {
  title: string;
  onClose: () => void;
  /** Long lists open at half height; short pickers and forms skip it. */
  long?: boolean;
  children: (close: () => void) => ReactNode;
};

/** A modal bottom sheet titled by its trigger, with Pocket content. */
export function AddSheet({
  title,
  onClose,
  long = false,
  children,
}: SheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const ref = useRef<ModalBottomSheetRef>(null);
  // Close even if the slide out fails.
  const close = () => {
    const sheet = ref.current;
    closeAfter(sheet ? () => sheet.hide() : undefined, onClose);
  };
  return (
    <PocketHost style={styles.host}>
      <ModalBottomSheet
        ref={ref}
        onDismissRequest={onClose}
        skipPartiallyExpanded={!long}
        containerColor={theme.colors.surfaceContainerLow}
        scrimColor={withOpacity(theme.colors.scrim, elevation.scrimOpacity)}
      >
        <RNHostView matchContents>
          <View
            style={[styles.sheet, { paddingBottom: space[4] + insets.bottom }]}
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
            {children(close)}
          </View>
        </RNHostView>
      </ModalBottomSheet>
    </PocketHost>
  );
}

/** A one-line row in a picker sheet; the chosen one carries `check`. */
function PickRow({
  label,
  selected,
  onPress,
  leading,
  trailing,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      android_ripple={{
        color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
      }}
      style={[
        styles.row,
        selected ? { backgroundColor: theme.colors.secondaryContainer } : null,
      ]}
    >
      {leading}
      <Text
        numberOfLines={1}
        style={[
          textStyle("bodyLarge"),
          styles.rowLabel,
          {
            color: selected
              ? theme.colors.onSecondaryContainer
              : theme.colors.onSurface,
          },
        ]}
      >
        {label}
      </Text>
      {trailing}
      {selected ? (
        <Icon
          name="check"
          size={size.iconDense}
          color={theme.colors.onSecondaryContainer}
        />
      ) : null}
    </Pressable>
  );
}

/** _Compte_: the open accounts with their balance; closes on selection. */
export function AccountSheet({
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
    <AddSheet title={ADD_COPY.account} onClose={onClose}>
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
              onPick(a.id);
              close();
            }}
          />
        ))
      }
    </AddSheet>
  );
}

/** _Date_: _Aujourd’hui_, _Hier_, _Autre date…_ (the native date picker, no future day). */
export function DateSheet({
  value,
  today,
  yesterday,
  onPick,
  onClose,
}: {
  value: IsoDate;
  today: IsoDate;
  yesterday: IsoDate;
  onPick: (date: IsoDate) => void;
  onClose: () => void;
}) {
  const [other, setOther] = useState(false);
  return (
    <AddSheet title={ADD_COPY.date} onClose={onClose}>
      {(close) => (
        <>
          <PickRow
            label={ADD_COPY.today}
            selected={value === today}
            onPress={() => {
              onPick(today);
              close();
            }}
          />
          <PickRow
            label={ADD_COPY.yesterday}
            selected={value === yesterday}
            onPress={() => {
              onPick(yesterday);
              close();
            }}
          />
          <PickRow
            label={ADD_COPY.otherDate}
            selected={value !== today && value !== yesterday}
            onPress={() => setOther(true)}
          />
          {other ? (
            <View style={styles.field}>
              <DateField
                label={ADD_COPY.date}
                value={value}
                max={today}
                onChange={(date) => {
                  onPick(date);
                  close();
                }}
              />
            </View>
          ) : null}
        </>
      )}
    </AddSheet>
  );
}

/** _Toutes les lignes_: search, _Hors plan_ first, lines by group in plan order. */
export function LinePickerSheet({
  sections,
  query,
  onQuery,
  selectedId,
  onPick,
  onClose,
}: {
  sections: PickerSection[];
  query: string;
  onQuery: (q: string) => void;
  selectedId: Id | null;
  onPick: (chip: LikelyLine | null) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const count = sections.reduce((n, s) => n + s.rows.length, 0);
  return (
    <AddSheet title={ADD_COPY.allLines} onClose={onClose} long>
      {(close) => (
        <View>
          <View style={styles.field}>
            <SearchField
              label={ADD_COPY.searchLine}
              value={query}
              onChange={onQuery}
              onClear={() => onQuery("")}
            />
          </View>
          <Text accessibilityLiveRegion="polite" style={styles.hidden}>
            {query ? ADD_COPY.lineCount(count) : ""}
          </Text>
          <ScrollView nestedScrollEnabled style={{ maxHeight: height * 0.6 }}>
            {query === "" ? (
              <PickRow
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
                      { color: theme.colors.onSurface },
                    ]}
                  >
                    {section.group.name}
                  </Text>
                </View>
                {section.rows.map((row) => (
                  <PickRow
                    key={row.line.id}
                    label={row.line.name}
                    selected={row.line.id === selectedId}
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
              </View>
            ))}
          </ScrollView>
        </View>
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
  countsForChoices,
  onCountsFor,
  focus,
  onClose,
}: {
  description: string;
  onDescription: (text: string) => void;
  tags: string[];
  onTags: (tags: string[]) => void;
  recentTags: string[];
  /** Expense mode only. */
  refund: boolean | null;
  onRefund: (on: boolean) => void;
  countsFor: MonthKey;
  countsForChoices: MonthKey[];
  onCountsFor: (month: MonthKey) => void;
  focus: "description" | "tags" | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [draftTag, setDraftTag] = useState("");
  const addTag = (name: string) => {
    const next = withTypedTag(tags, name);
    if (next !== tags) onTags(next);
    setDraftTag("");
  };
  // Dismissed (scrim, drag, back) with a tag typed but not submitted: it's
  // added, as _Terminé_ does.
  const finish = () => {
    addTag(draftTag);
    onClose();
  };
  const suggestions = recentTags
    .filter(
      (t) =>
        !tags.some(
          (s) => s.toLocaleLowerCase("fr") === t.toLocaleLowerCase("fr"),
        ),
    )
    .slice(0, 6);
  return (
    <AddSheet title={ADD_COPY.moreOptions} onClose={finish}>
      {(close) => (
        <View style={styles.form}>
          <TextField
            label={ADD_COPY.description}
            value={description}
            onChangeText={onDescription}
            placeholder={ADD_COPY.descriptionPlaceholder}
            autoFocus={focus === "description"}
            maxLength={200}
          />
          <View style={styles.tags}>
            {tags.map((t) => (
              <Chip
                key={t}
                label={t}
                onRemove={() => onTags(tags.filter((x) => x !== t))}
              />
            ))}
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
          {suggestions.length > 0 ? (
            <View style={styles.tags}>
              {suggestions.map((t) => (
                <Chip
                  key={t}
                  label={t}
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
            </View>
          ) : null}
          {refund !== null ? (
            <Switch
              label={ADD_COPY.refund}
              checked={refund}
              onChange={onRefund}
            />
          ) : null}
          <SelectField
            label={ADD_COPY.countsForLabel}
            value={countsFor}
            options={countsForChoices.map((m) => ({
              value: m,
              label: ADD_COPY.countsFor(m),
            }))}
            onChange={(m) => onCountsFor(m as MonthKey)}
          />
          <Button
            variant="primary"
            fullWidth
            label={ADD_COPY.done}
            // Closing adds a tag typed but not submitted (`finish`).
            onPress={close}
          />
        </View>
      )}
    </AddSheet>
  );
}

/** _Abandonner les modifications ?_: _Continuer l’édition_ is the default and what dismissing does. */
export function DiscardDialog({
  onDiscard,
  onKeep,
}: {
  onDiscard: () => void;
  onKeep: () => void;
}) {
  const theme = useTheme();
  return (
    <PocketHost style={styles.host}>
      <AlertDialog
        onDismissRequest={onKeep}
        colors={{ containerColor: theme.colors.surfaceContainerHigh }}
      >
        <AlertDialog.Title>
          <ComposeText>{ADD_COPY.discardTitle}</ComposeText>
        </AlertDialog.Title>
        <AlertDialog.ConfirmButton>
          <TextButton
            onClick={onDiscard}
            colors={{ contentColor: theme.colors.error }}
          >
            <ComposeText>{ADD_COPY.discard}</ComposeText>
          </TextButton>
        </AlertDialog.ConfirmButton>
        <AlertDialog.DismissButton>
          <TextButton onClick={onKeep}>
            <ComposeText>{ADD_COPY.keepEditing}</ComposeText>
          </TextButton>
        </AlertDialog.DismissButton>
      </AlertDialog>
    </PocketHost>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", width: 1, height: 1 },
  sheet: { paddingTop: 0 },
  title: { paddingHorizontal: space[6], paddingBottom: space[4] },
  row: {
    minHeight: size.listOneLine,
    paddingHorizontal: space[6],
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
  },
  rowLabel: { flex: 1 },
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
  tags: { flexDirection: "row", flexWrap: "wrap", columnGap: space[2] },
});

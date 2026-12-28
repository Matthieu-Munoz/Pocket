// A usual line's short sheet (onboarding design § Setup): its amount on
// Pocket's keys, its day with − and +, where _Épargne_'s money goes, one
// button. `line`: the stored one it reopens, with _Supprimer_. What it makes
// takes ids chosen as it opens, so pressing again after a failure finishes
// the job.
import {
  SETUP_FLOW_COPY as COPY,
  type Id,
  type IsoDate,
  type Line,
  type MonthKey,
  newId,
  newUsualIds,
  type PotWithBalance,
  savingsPlace,
  type UsualLine,
  usualDay,
  usualDayStep,
  usualLineCommands,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { objectTextStyle } from "../../fonts";
import { AmountEntry } from "../../objects/AmountEntry";
import { SheetKeypad } from "../../objects/SheetKeypad";
import { useSheetAmount } from "../../objects/useSheetAmount";
import { writeErrorMessage } from "../../plan/useOnline";
import { FormError } from "../../system/FormError";
import { FormSheet, SheetButton } from "../../system/FormSheet";
import { haptic } from "../../system/haptics";
import { IconButton } from "../../system/IconButton";
import { useTheme } from "../../theme";
import { RemoveButton } from "../removal";
import { runAll, type SetupStore } from "../writes";

export function UsualSheet({
  usual,
  line,
  store,
  pots,
  accountId,
  groupIds,
  month,
  today,
  onSaving,
  onSaved,
  onClose,
  onRemove,
}: {
  usual: UsualLine;
  line: Line | null;
  store: SetupStore;
  pots: readonly PotWithBalance[];
  accountId: Id | null;
  /** The starter groups' ids, the step's: any of its sheets may make them. */
  groupIds: readonly Id[];
  month: MonthKey;
  today: IsoDate;
  /** The line about to be made, or null when it wasn't. */
  onSaving: (id: Id | null) => void;
  /** Saved: the sheet leaves, then `onClose`. */
  onSaved: (id: Id) => void;
  onClose: () => void;
  onRemove: (line: Line) => void;
}) {
  const { colors } = useTheme();
  const [ids] = useState(() => newUsualIds(newId, groupIds));
  const first = line?.amount ?? null;
  const firstDay = line ? line.dueDay : usual.day;
  const entry = useSheetAmount(first);
  const [day, setDay] = useState(firstDay);
  const [place] = useState(() => {
    if (usual.kind !== "savings") return null;
    if (line) {
      const pot = pots.find((p) => p.id === line.potId);
      return pot ? COPY.savingsPot(pot.name) : null;
    }
    const to = savingsPlace(store.state());
    return to.kind === "pot"
      ? COPY.savingsPot(to.name)
      : to.kind === "newPot"
        ? COPY.savingsNewPot
        : COPY.savingsNewAccount;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Read live: two presses in one frame both see `saving` false.
  const busy = useRef(false);
  const amount = entry.cents;
  const ready = amount !== null && amount > 0;

  const save = async (close: () => void) => {
    if (busy.current || amount === null || !ready) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    // One already stored by a lost save only changes: its bar stays filled.
    if (!line && !store.state().get("line", ids.line)) onSaving(ids.line);
    try {
      await runAll(
        store.run,
        usualLineCommands(
          store.state(),
          { usual, amount, day, line, accountId },
          ids,
          { month, today },
        ),
      );
    } catch (cause) {
      busy.current = false;
      haptic("reject");
      onSaving(null);
      setError(writeErrorMessage(cause));
      setSaving(false);
      return;
    }
    // Saved, it stays busy: a press while the sheet leaves does nothing.
    haptic("confirm");
    onSaved(line?.id ?? ids.line);
    close();
  };
  const step = (by: 1 | -1) =>
    setDay((now) =>
      now === null || busy.current ? now : usualDayStep(now, by),
    );

  return (
    <FormSheet
      title={usual.name}
      cross
      dirty={
        !saving &&
        (amount !== first || day !== firstDay || entry.refused !== null)
      }
      keypad={(bottomInset) => (
        <SheetKeypad
          onKey={(key) => {
            if (!busy.current) entry.press(key);
          }}
          bottomInset={bottomInset}
        />
      )}
      onClose={onClose}
      action={(close) => (
        <View style={styles.actions}>
          {line ? (
            <RemoveButton
              disabled={saving}
              onPress={() => {
                close();
                onRemove(line);
                return true;
              }}
            />
          ) : null}
          <SheetButton
            object
            foot
            label={line ? COPY.save : COPY.addToPlan}
            loading={saving}
            disabled={!ready}
            onPress={() => void save(close)}
          />
        </View>
      )}
    >
      <FormError gap={space[3]} message={error} icon="error" />
      <AmountEntry
        ink
        label={usual.name}
        {...entry.entry}
        supportingText={entry.helper ?? place ?? undefined}
      />
      <View style={styles.day}>
        {day === null ? (
          <Text style={[styles.words, { color: colors.onSurface }]}>
            {COPY.flowing}
          </Text>
        ) : (
          <>
            <DayButton
              icon="remove"
              label={COPY.dayEarlier}
              onPress={() => step(-1)}
            />
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.words, { color: colors.onSurface }]}
            >
              {usualDay(usual, day)}
            </Text>
            <DayButton
              icon="add"
              label={COPY.dayLater}
              onPress={() => step(1)}
            />
          </>
        )}
      </View>
    </FormSheet>
  );
}

/** The kit's icon button on the lock's 44 square. */
function DayButton(props: {
  icon: "remove" | "add";
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View>
      <View
        pointerEvents="none"
        style={[styles.square, { backgroundColor: colors.surfaceContainer }]}
      />
      <IconButton {...props} color={colors.onSurface} />
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { alignItems: "center", gap: space[2] },
  // 6 under the amount and 12 from the squares, less what the targets take.
  day: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: size.touchTarget,
    marginTop: space[1],
    gap: space[2] + space.half,
  },
  square: {
    ...StyleSheet.absoluteFill,
    margin: space.half,
    borderRadius: corner.medium,
  },
  words: {
    ...objectTextStyle("labelLoose"),
    flexShrink: 1,
    textAlign: "center",
  },
});

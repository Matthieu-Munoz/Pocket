// Step 6, _Avant Pocket_ (setup.md § Step 6): the dated lines due so far
// this month, those due before today checked, each amount editable (ink once
// checked, pencil otherwise); the day-to-day total, detailed per line on
// demand, what is left to share out counting down (the rest counts hors
// plan; audit S9); the live _Reste à dépenser
// aujourd’hui_, the one large result strip (`amount.display`, ink, the
// figure the Home hero will show; audit S1), pinned above the buttons.
// _Commencer_ records them as before-Pocket entries and
// finishes setup; _Passer_ finishes without.
import type { Cents, Id } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useMemo, useState } from "react";
import {
  AccessibilityInfo,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { stacksAt } from "../../font-scale";
import { textStyle } from "../../fonts";
import { localApi as api } from "../../plan/pocket-store";
import { MoneyText, widenSeparators } from "../../pocket/MoneyText";
import { ResultStrip } from "../../pocket/ResultStrip";
import { AmountField } from "../../system/AmountField";
import { Button } from "../../system/Button";
import { Checkbox } from "../../system/Checkbox";
import { IconButton } from "../../system/IconButton";
import { useTheme } from "../../theme";
import {
  type AlreadyRow,
  alreadyRows,
  beforePocketBody,
  dayToDayLines,
  plannedHint,
  preChecked,
  rowLabel,
  splitView,
} from "../already";
import { SETUP_COPY as C } from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { alreadyPreview } from "../preview";

function toggled<T>(set: ReadonlySet<T>, value: T, on: boolean): Set<T> {
  const next = new Set(set);
  if (on) next.add(value);
  else next.delete(value);
  return next;
}

export function AlreadyStep() {
  const { colors } = useTheme();
  const { ctx, today } = useSetup();
  const { busy, advance, errorBox } = useSetupNav();
  // From 130 % the amount goes under the name, so the name keeps the row's
  // width and breaks only between words (10-accessibility § Text size).
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const figure = (amount: Cents | null, on: boolean) =>
    amount === null ? null : (
      // Not a stop of its own: the checkbox's label says it (MP-A3).
      <MoneyText
        cents={amount}
        kind={on ? "real" : "planned"}
        importantForAccessibility="no"
      />
    );
  const rows = useMemo(() => alreadyRows(today, ctx), [today, ctx]);
  const spending = useMemo(() => dayToDayLines(today, ctx), [today, ctx]);

  const [checked, setChecked] = useState<ReadonlySet<Id>>(
    () =>
      new Set(rows.filter((r) => preChecked(r, today)).map((r) => r.line.id)),
  );
  const [amounts, setAmounts] = useState<ReadonlyMap<Id, Cents | null>>(
    () => new Map(),
  );
  const [editing, setEditing] = useState<ReadonlySet<Id>>(() => new Set());
  const [errors, setErrors] = useState<ReadonlyMap<Id, string>>(
    () => new Map(),
  );
  const [total, setTotal] = useState<Cents | null>(null);
  const [detail, setDetail] = useState(false);
  const [byLine, setByLine] = useState<ReadonlyMap<Id, Cents | null>>(
    () => new Map(),
  );
  const saving = busy !== null;
  const input = { checked, amounts, total, detail, byLine };
  const preview = alreadyPreview(rows, input, ctx, today);
  const split = detail ? splitView(total, byLine) : null;

  const amountOf = (row: AlreadyRow): Cents | null =>
    amounts.has(row.line.id) ? (amounts.get(row.line.id) ?? null) : row.planned;

  const start = () =>
    void advance("continue", async () => {
      const result = beforePocketBody(rows, input);
      if (!result.ok) {
        setErrors(result.errors);
        setEditing((open) => new Set([...open, ...result.errors.keys()]));
        const first = rows.find((r) => result.errors.has(r.line.id));
        const message = first ? result.errors.get(first.line.id) : null;
        if (first && message)
          AccessibilityInfo.announceForAccessibility(
            `${first.line.name} : ${message}`,
          );
        return false;
      }
      setErrors(new Map());
      await api.setupBeforePocket({ body: result.body });
      return true;
    });

  return (
    <StepLayout
      errorBox={errorBox}
      bottom={
        <>
          <ResultStrip
            label={C.leftToSpendToday}
            amount={preview}
            kind="real"
            size="display"
          />
          <StepButtons
            busy={busy}
            onSkip={() => void advance("skip")}
            onContinue={start}
          />
        </>
      }
    >
      {rows.length > 0 ? (
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[textStyle("titleMedium"), { color: colors.onSurface }]}
          >
            {C.incomeAndBills}
          </Text>
          <View style={styles.list}>
            {rows.map((row) => {
              const id = row.line.id;
              const on = checked.has(id);
              const amount = amountOf(row);
              const open = editing.has(id);
              return (
                <View key={id}>
                  <Checkbox
                    label={row.line.name}
                    accessibilityLabel={rowLabel(row)}
                    checked={on}
                    disabled={saving}
                    error={errors.has(id)}
                    onChange={(value) =>
                      setChecked((s) => toggled(s, id, value))
                    }
                    detail={stacked ? figure(amount, on) : undefined}
                    trailing={
                      <View style={styles.trailing}>
                        {stacked ? null : figure(amount, on)}
                        <IconButton
                          icon="edit"
                          label={`${C.editAmount}, ${row.line.name}`}
                          disabled={saving}
                          onPress={() =>
                            setEditing((s) => toggled(s, id, !s.has(id)))
                          }
                        />
                      </View>
                    }
                  />
                  {open ? (
                    <View style={styles.amount}>
                      <AmountField
                        label={row.line.name}
                        value={amount}
                        disabled={saving}
                        errorText={errors.get(id) ?? null}
                        onChange={(cents) => {
                          setAmounts((m) => new Map(m).set(id, cents));
                          if (errors.has(id)) {
                            setErrors((e) => {
                              const next = new Map(e);
                              next.delete(id);
                              return next;
                            });
                          }
                        }}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
      <View style={styles.section}>
        <AmountField
          label={C.spentDayToDay}
          value={total}
          allowZero
          disabled={saving}
          onChange={(cents) => setTotal(cents)}
        />
        {spending.length > 0 ? (
          <>
            <View style={styles.textButton}>
              <Button
                variant="text"
                icon={detail ? "expand_less" : "expand_more"}
                label={C.detailByLine}
                onPress={() => setDetail((d) => !d)}
              />
            </View>
            {split ? (
              <Text
                accessibilityLabel={split.spoken}
                style={[
                  textStyle("bodyMedium"),
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {widenSeparators(split.text, textStyle("bodyMedium"))}
              </Text>
            ) : null}
            {detail
              ? spending.map(({ line, planned }) => (
                  <AmountField
                    key={line.id}
                    label={line.name}
                    value={byLine.get(line.id) ?? null}
                    placeholder={planned > 0 ? plannedHint(planned) : undefined}
                    placeholderAtRest
                    allowZero
                    disabled={saving}
                    onChange={(cents) =>
                      setByLine((m) => new Map(m).set(line.id, cents))
                    }
                  />
                ))
              : null}
          </>
        ) : null}
      </View>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[3] },
  list: { marginHorizontal: -space[4] },
  trailing: { flexDirection: "row", alignItems: "center", gap: space[1] },
  amount: { paddingHorizontal: space[4], paddingBottom: space[3] },
  textButton: { alignItems: "flex-start", marginStart: -space[4] },
});

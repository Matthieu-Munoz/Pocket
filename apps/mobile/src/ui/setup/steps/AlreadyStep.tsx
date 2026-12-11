// Step 6, _Avant Pocket_ (setup.md § Step 6): the dated lines due so far
// this month, those due before today checked, each amount editable (ink once
// checked, pencil otherwise); the day-to-day total, detailed per line on
// demand (the rest counts hors plan); the live _Reste à dépenser
// aujourd’hui_. _Commencer_ records them as before-Pocket entries and
// finishes setup; _Passer_ finishes without.
import type { Cents, Id } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useMemo, useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { api } from "@/data/api";
import { textStyle } from "../../fonts";
import { MoneyText } from "../../pocket/MoneyText";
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
  preChecked,
  rowLabel,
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
          <View accessibilityLiveRegion="polite" style={styles.preview}>
            <Text
              style={[
                textStyle("titleSmall"),
                styles.previewLabel,
                { color: colors.onSurface },
              ]}
            >
              {C.leftToSpendToday}
            </Text>
            <MoneyText cents={preview} kind="planned" amountStyle="title" />
          </View>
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
                    trailing={
                      <View style={styles.trailing}>
                        {amount !== null ? (
                          <MoneyText
                            cents={amount}
                            kind={on ? "real" : "planned"}
                          />
                        ) : null}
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
            {detail
              ? spending.map(({ line }) => (
                  <AmountField
                    key={line.id}
                    label={line.name}
                    value={byLine.get(line.id) ?? null}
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
  preview: { flexDirection: "row", alignItems: "baseline", gap: space[2] },
  previewLabel: { flex: 1 },
});

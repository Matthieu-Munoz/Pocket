// _Ce qui n’était pas prévu_ and _Pas prévu en octobre_ (reports.md), and
// _Prévoir_'s tray (§ Prévoir): the amount rounded up, − and + by its step,
// the margin it leaves said before saving, then _Ajouter au plan_ with the
// snackbar's _Annuler_. The tray is the object sheet's own motion
// (`FormSheet` `cross`); a habit opens in place as the bars do, and an amount
// dips where it is as its keys change it.
import {
  REPORTS_COPY as C,
  type CommandType,
  formatMoney,
  type Id,
  type MonthKey,
  monthWord,
  newId,
  prevoirCommands,
  prevoirDraft,
  prevoirSet,
  prevoirStep,
  spokenMoney,
  type UnplannedHabit,
} from "@pocket/shared";
import { corner, space } from "@pocket/tokens";
import { type RefObject, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { localController } from "@/data/local-store/device";
import { UNPLANNED } from "../activity/filters";
import { openAfterClose, openTransaction } from "../activity/routes";
import type { KeypadKey } from "../add/keypad-input";
import { SheetActions } from "../ahead/SheetActions";
import { amountTextStyle, sheetAmountStyle, textStyle } from "../fonts";
import { openLineIn, openOperations } from "../home/line-routes";
import { AmountEntry } from "../objects/AmountEntry";
import { objectTextStyle } from "../objects/object-type";
import { SheetKeypad, useKeypadAmount } from "../objects/SheetKeypad";
import { boardStyle } from "../plan/board-style";
import { runOn } from "../plan/local-api";
import { MoneyInText } from "../pocket/MoneyInText";
import { Button } from "../system/Button";
import { useValueFade } from "../system/CrossFade";
import { FormSheet } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { IconButton } from "../system/IconButton";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { LeadingRow } from "./LeadingRow";
import { ReportsBar, useOneOpen } from "./ReportsBars";
import type {
  HabitText,
  monthUnplannedText,
  ReportsRead,
  unplannedText,
} from "./reports-model";

export function UnplannedSection({
  text,
  onPlan,
}: {
  text: NonNullable<ReturnType<typeof unplannedText>>;
  onPlan: (habit: HabitText) => void;
}) {
  const { pocket } = useTheme();
  const { open, toggle } = useOneOpen();
  const ink = { color: pocket.ink };
  return (
    <View style={styles.section}>
      <SectionTitle title={C.unplannedTitle} />
      {text.share ? (
        <Text style={[textStyle("bodyLarge"), styles.lead, ink]}>
          {text.share.bold ? (
            <Text style={boardStyle.label}>{text.share.bold}</Text>
          ) : null}
          {text.share.rest}
        </Text>
      ) : null}
      <RowMotion scope="habits">
        {text.habits.map((h) => (
          <ReportsBar
            key={h.key}
            name={h.name}
            hint={h.meta}
            icon={null}
            color={null}
            level={h.level}
            amount={h.amount}
            spoken={h.spoken}
            open={open === h.key}
            onToggle={() => toggle(h.key)}
          >
            {h.rows.map((r) => (
              <LeadingRow
                key={r.id}
                onPress={r.tx ? () => openTransaction(r.tx as Id) : null}
                style={styles.row}
              >
                <Text style={[textStyle("bodyLarge"), styles.rowName, ink]}>
                  {r.name}
                  {r.when ? (
                    <Text
                      style={[
                        textStyle("bodyMedium"),
                        { color: pocket.pencil },
                      ]}
                    >
                      {`  ${r.when}`}
                    </Text>
                  ) : null}
                </Text>
                <MoneyInText style={[AMOUNT, ink]}>{r.amount}</MoneyInText>
              </LeadingRow>
            ))}
            {h.inPlan ? (
              <LeadingRow
                onPress={
                  h.planned
                    ? () => {
                        if (h.planned)
                          openLineIn(h.planned.from, h.planned.lineId);
                      }
                    : null
                }
                style={styles.said}
              >
                <MoneyInText style={[textStyle("bodyMedium"), ink]}>
                  {h.inPlan}
                </MoneyInText>
              </LeadingRow>
            ) : h.button ? (
              <View style={styles.actions}>
                <Button
                  object
                  variant="tonal"
                  label={h.button}
                  accessibilityLabel={`${C.planButton(spokenMoney(h.habit.suggested))}, ${h.name}`}
                  onPress={() => onPlan(h)}
                />
              </View>
            ) : null}
          </ReportsBar>
        ))}
      </RowMotion>
    </View>
  );
}

export function MonthUnplannedSection({
  text,
}: {
  text: NonNullable<ReturnType<typeof monthUnplannedText>>;
}) {
  const { pocket } = useTheme();
  const ink = { color: pocket.ink };
  return (
    <View style={styles.section}>
      <SectionTitle title={text.title} perMonth={false} />
      <RowMotion scope={text.title}>
        {text.rows.map((r) => (
          <LeadingRow
            key={r.id}
            onPress={() =>
              r.tx
                ? openTransaction(r.tx)
                : openOperations(UNPLANNED as Id, text.month)
            }
            style={styles.row}
          >
            <Text style={[textStyle("bodyLarge"), styles.rowName, ink]}>
              {r.name}
            </Text>
            <MoneyInText style={[AMOUNT, ink]}>{r.amount}</MoneyInText>
          </LeadingRow>
        ))}
      </RowMotion>
      {text.late ? (
        <LeadingRow
          onPress={() => openAfterClose({ month: text.month })}
          style={styles.said}
        >
          <MoneyInText
            style={[textStyle("bodyMedium"), { color: pocket.pencil }]}
          >
            {text.late}
          </MoneyInText>
        </LeadingRow>
      ) : null}
    </View>
  );
}

/** A section's title, with _par mois_ at its end over several months. */
export function SectionTitle({
  title,
  perMonth = true,
}: {
  title: string;
  perMonth?: boolean;
}) {
  const { pocket } = useTheme();
  return (
    <View style={styles.title}>
      <MoneyInText
        accessibilityRole="header"
        style={[boardStyle.title, styles.titleText, { color: pocket.ink }]}
      >
        {title}
      </MoneyInText>
      {perMonth ? (
        <Text style={[objectTextStyle("caption"), { color: pocket.pencil }]}>
          {C.perMonth}
        </Text>
      ) : null}
    </View>
  );
}

/** _Prévoir_'s tray. The store supplies the saved row, including after Undo. */
export function PrevoirSheet({
  habit,
  read,
  onClose,
  available,
}: {
  habit: UnplannedHabit;
  read: NonNullable<ReportsRead>;
  onClose: () => void;
  available: boolean;
}) {
  const { pocket } = useTheme();
  const snackbar = useSnackbar();
  const { nextMonth, surprisesLine } = read.bundle;
  const existing = habit.kind === "oneOff" ? surprisesLine : null;
  const [amount, setAmount] = useState(habit.suggested);
  // Pressed, the figure is typed (HZ-42). A step hands the keys a new amount
  // to start from (`round`), which the next key replaces.
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState<number | null>(habit.suggested);
  const [round, setRound] = useState(0);
  const keys = useRef<((key: KeypadKey) => void) | null>(null);
  const step = (way: "less" | "more") => {
    const next = prevoirStep(draft, way).amount;
    setAmount(next);
    setTyped(next);
    setRound((n) => n + 1);
  };
  const draft = prevoirDraft(
    habit,
    amount,
    nextMonth.margin,
    existing?.ended ? 0 : (existing?.override ?? existing?.amount),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const dips = useValueFade(draft.amount);
  // A sync can plan this habit elsewhere. Dismiss its stale draft, but
  // let our own successful save finish the native sheet dismissal.
  useEffect(() => {
    if (!available && !busy) onClose();
  }, [available, busy, onClose]);
  if (!available && !busy) return null;
  const oneOff = habit.kind === "oneOff";
  const name = oneOff ? C.surprisesLine : (habit.name ?? C.surprisesLine);
  const month = monthWord(nextMonth.month as MonthKey);
  const ink = { color: pocket.ink };
  const figure = sheetAmountStyle("pot", "planned", "bold");
  async function add(done: () => void) {
    if (locked.current || !available || !read.groupId) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const phase = localController().getPhase();
      const store = phase.phase === "ready" ? phase.store : null;
      const { write, undo } = prevoirCommands(read.bundle, {
        habit,
        name,
        amount: draft.amount,
        groupId: read.groupId,
        id: newId(),
      });
      await runOn<CommandType>(store, write);
      haptic("confirm");
      done();
      snackbar.show({
        message: C.plannedSnack(name, formatMoney(draft.amount), month),
        action: {
          label: C.undo,
          onPress: () => {
            void runOn<CommandType>(store, undo).catch((e: unknown) =>
              snackbar.show({
                message: e instanceof Error ? e.message : String(e),
              }),
            );
          },
        },
      });
    } catch (e) {
      haptic("reject");
      setError(e instanceof Error ? e.message : String(e));
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <FormSheet
      cross
      dirty={typing && typed !== habit.suggested && !busy}
      keypad={
        typing
          ? (bottomInset) => (
              <SheetKeypad
                onKey={(key) => keys.current?.(key)}
                bottomInset={bottomInset}
              />
            )
          : undefined
      }
      title={oneOff ? C.planOneOffsTitle : C.planTitle(name)}
      onClose={onClose}
      action={(done) => (
        <SheetActions error={error}>
          <View style={styles.primary}>
            <Button
              variant="primary"
              fullWidth
              label={C.addToPlan}
              loading={busy}
              disabled={!read.groupId || !typed}
              onPress={() => void add(done)}
            />
          </View>
          <Button variant="text" label={C.later} onPress={done} />
        </SheetActions>
      )}
    >
      <View style={styles.sheet}>
        <View style={styles.amountRow}>
          <View style={styles.rowName}>
            <Text
              style={[objectTextStyle("caption"), { color: pocket.pencil }]}
            >
              {C.perMonthFrom(month)}
            </Text>
            <Reveal open={!typing}>
              <RingPressable
                ring={{ radius: corner.small, inside: true }}
                accessibilityRole="button"
                onPress={() => setTyping(true)}
              >
                <Animated.View style={dips}>
                  <MoneyInText
                    accessibilityLiveRegion="polite"
                    accessibilityLabel={spokenMoney(draft.amount)}
                    style={[figure, ink]}
                  >
                    {formatMoney(draft.amount)}
                  </MoneyInText>
                </Animated.View>
              </RingPressable>
            </Reveal>
          </View>
          <IconButton
            icon="remove"
            label={C.less}
            disabled={!draft.canLess}
            onPress={() => step("less")}
          />
          <IconButton
            icon="add"
            label={C.more}
            disabled={!draft.canMore}
            onPress={() => step("more")}
          />
        </View>
        <Reveal open={typing} gap={space[3]}>
          {typing ? (
            <TypedAmount
              key={round}
              label={C.perMonthFrom(month)}
              start={amount}
              keys={keys}
              onAmount={(cents) => {
                setTyped(cents);
                if (cents) setAmount(prevoirSet(draft, cents).amount);
              }}
            />
          ) : null}
        </Reveal>
        <Animated.View style={dips}>
          <MoneyInText
            accessibilityLiveRegion="polite"
            style={[textStyle("bodyLarge"), ink]}
          >
            {C.marginMoves(
              formatMoney(draft.marginBefore, { centsMode: "always" }),
              formatMoney(draft.marginAfter, { centsMode: "always" }),
            )}
          </MoneyInText>
        </Animated.View>
      </View>
    </FormSheet>
  );
}

/** _Prévoir_'s figure while it is typed: the sheet's keys write in it. */
function TypedAmount({
  label,
  start,
  keys,
  onAmount,
}: {
  label: string;
  start: number;
  /** The sheet's keys, at its foot. */
  keys: RefObject<((key: KeypadKey) => void) | null>;
  onAmount: (cents: number | null) => void;
}) {
  const entry = useKeypadAmount(start);
  const { cents, press } = entry;
  useEffect(() => {
    keys.current = press;
  });
  const tell = useRef(onAmount);
  tell.current = onAmount;
  useEffect(() => tell.current(cents), [cents]);
  return (
    <AmountEntry
      label={label}
      text={entry.text}
      filled={entry.filled}
      onKey={entry.press}
      supportingText={entry.helper}
    />
  );
}

/** A purchase's amount: real, never pencil. */
const AMOUNT = amountTextStyle("body", "real");

const styles = StyleSheet.create({
  section: { marginTop: space[6] },
  title: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space[2],
    marginBottom: space[2],
  },
  titleText: { flex: 1 },
  lead: { marginBottom: space[2] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: space[10],
  },
  rowName: { flex: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", marginTop: space[2] },
  // A sentence that leads somewhere: its words where they were, on a taller
  // target.
  said: { paddingVertical: space[2], marginVertical: -space[2] },
  primary: { width: "100%" },
  sheet: { paddingHorizontal: space[3], gap: space[3] },
  amountRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
});

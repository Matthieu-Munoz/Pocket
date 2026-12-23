// The line editor's fields on Android (plan.md § Line editor, § Fields by
// kind), shared by the full-screen editor and setup's quick line sheet. Two
// orders (audit P11, `order`): a new line has _Nom_, _Genre_ (radio group)
// and for a _Dépense_ its _Quand ?_ (owner round 3), _Groupe_, then _Montant_, _Fréquence_ and its month or, for a weekly line,
// its _Jour_, and the day for dated kinds; an existing line starts with
// _Montant_, _Fréquence_ and what hangs off it, then _Nom_, _Genre_ collapsed
// to one row (the kind's name and _Changer_, which opens the radio group in
// place, TalkBack's focus on the chosen kind), _Groupe_. Then the kind's own switches, then _Plus d’options_
// expanding in place: in the line editor _Icône_ (D14.6), then _À partir de_
// / _Jusqu’à_, _Automatique_, _Report_, _Compte_. The state and its checks are `line-form`'s.
// A field that another choice brings opens its height under it and leaves
// with its last value (`Reveal`); one that takes another's place cross-fades
// with it. _Plus d’options_ opens in place and comes into view.
import {
  type AccountWithBalance,
  addMonths,
  capitalize,
  DATED_LINE_KINDS,
  EXPENSE_TIMINGS,
  type ExpenseTiming,
  FREQUENCIES,
  FREQUENCY_LABELS,
  type Frequency,
  formWithKind,
  type Group,
  genreOfKind,
  kindOfGenre,
  kindOfTiming,
  LINE_GENRES,
  LINE_KIND_LABELS,
  type LineGenre,
  type LineKind,
  type MonthKey,
  monthName,
  monthsBetween,
  NBSP,
  type PotWithBalance,
  TIMING_LEGEND,
  timingOfKind,
  WEEK_DAY_OPTIONS,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { type ReactNode, useContext, useMemo, useRef, useState } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import { fieldValueStyle, textStyle } from "../fonts";
import { Unfold } from "../objects/Unfold";
import { AmountField } from "../system/AmountField";
import { Button } from "../system/Button";
import { CrossFade } from "../system/CrossFade";
import { InlineFields } from "../system/FieldFrame";
import { FieldRow } from "../system/FieldRow";
import { RadioGroup } from "../system/RadioGroup";
import { Reveal } from "../system/Reveal";
import { RowMotion } from "../system/RowMotion";
import { revealBy } from "../system/reveal-by";
import { SelectField } from "../system/SelectField";
import { Switch } from "../system/Switch";
import { ScreenScrollContext } from "../system/screen-scroll";
import { TextField } from "../system/TextField";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { PLAN_COPY as C, PLAN_SCREENS_COPY as PS } from "./copy";
import { FieldAnchor } from "./FieldAnchor";
import { LineIconField } from "./LineIconField";
import {
  type LineErrors,
  type LineFieldOrder,
  type LineForm,
  monthOptions,
} from "./line-form";
import { PLAN_MENU_COPY as M } from "./plan-menu-copy";

const DAY_LABELS: Partial<Record<LineKind, string>> = {
  income: C.receivedOn,
  bill: C.debitedOn,
  savings: C.paidOn,
};

/** Weekly is for day-to-day spending only (plan.md § Fields by kind). */
function frequencyOptions(kind: LineKind) {
  return FREQUENCIES.filter((f) => f !== "weekly" || kind === "spending").map(
    (f) => ({ value: f, label: FREQUENCY_LABELS[f] }),
  );
}

const MONTH_OF_YEAR = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1),
  label: capitalize(monthName(i + 1, "long")),
}));

const NO_END = "none";

/** _Jour_'s options as select values: _Pas de jour fixe_ is `NO_DAY`. */
const NO_DAY = "none";
const WEEK_DAYS = WEEK_DAY_OPTIONS.map((o) => ({
  value: o.value === null ? NO_DAY : String(o.value),
  label: o.label,
}));

export type LineFieldsProps = {
  /** `existing`: amount first, _Genre_ collapsed; `new`: _Nom_, _Genre_, _Groupe_ first. */
  order: LineFieldOrder;
  form: LineForm;
  update: (patch: Partial<LineForm>) => void;
  errors: LineErrors;
  readOnly: boolean;
  groups: readonly Group[];
  accounts: readonly AccountWithBalance[];
  pots: readonly PotWithBalance[];
  current: MonthKey;
  moreOpen: boolean;
  onMoreOpen: (open: boolean) => void;
  /** Between _Montant_ and _Fréquence_: the scope radio of an edited line. */
  afterAmount?: ReactNode;
  editor?: {
    amount: ReactNode;
    day: ReactNode;
    more: ReactNode;
    groupLabel: (group: Group) => string;
    placeholder: string;
  };
  /** _Montant différent pour décembre_ while the scope is this month only. */
  amountLabel?: string;
  /** The _Abonnement_ switch's helper, _Voir tous les abonnements_ (the line editor only). */
  onShowSubscriptions?: () => void;
  /**
   * Opens an editor over the draft (patterns § Pickers): `then` gets what it
   * made, and isn't called when it is cancelled. Absent: only choose.
   */
  onNewGroup?: Create;
  onNewPot?: Create;
  onNewAccount?: Create;
};

export type Create = (then: (id: string) => void) => void;

/** The option that makes another, and the account that follows the budget's: no id. */
const NEW = "new-item";
const DEFAULT = "default";

type Option = { value: string; label: string };
const withNew = (
  options: Option[],
  label: string,
  create: Create | undefined,
): Option[] => (create ? [...options, { value: NEW, label }] : options);
const pickOrCreate = (
  value: string,
  create: Create | undefined,
  choose: (id: string) => void,
) => (value === NEW ? create?.(choose) : choose(value));

export function LineFields({
  order,
  form,
  update,
  errors,
  readOnly,
  groups,
  accounts,
  pots,
  current,
  moreOpen,
  onMoreOpen,
  afterAmount,
  amountLabel,
  onShowSubscriptions,
  onNewGroup,
  onNewPot,
  onNewAccount,
  editor,
}: LineFieldsProps) {
  const dated = DATED_LINE_KINDS.includes(form.kind);
  const usablePots = pots.filter((p) => p.archivedAt === null);
  const payingAccounts = accounts.filter(
    (a) => a.kind !== "loan" && a.archivedAt === null,
  );
  const months = useMemo(() => {
    const values = [
      form.startMonth,
      form.endMonth,
      form.firstMonth,
      form.onceMonth,
    ].filter((m): m is MonthKey => m !== null);
    const sorted = [
      addMonths(current, -24),
      ...values,
      // 10 years ahead, 30 for a loan's payment: its real end can be entered.
      addMonths(current, form.loanAccountId ? 360 : 120),
    ].sort();
    const lo = sorted[0] ?? current;
    const hi = sorted[sorted.length - 1] ?? current;
    return monthOptions(
      current,
      monthsBetween(lo, current),
      monthsBetween(current, hi),
    );
  }, [
    current,
    form.startMonth,
    form.endMonth,
    form.firstMonth,
    form.onceMonth,
    form.loanAccountId,
  ]);
  const set = (patch: Partial<LineForm>) => {
    if (!readOnly) update(patch);
  };
  // An existing line's _Genre_ is one row until _Changer_ opens the group.
  const [kindOpen, setKindOpen] = useState(order === "new");
  const inline = useContext(InlineFields);
  // What a field that opens takes with it: inline rows sit on each other.
  const stack = editor || inline ? styles.inline : styles.fields;
  const { gap } = stack;
  const more = useScrollToOptions();
  // A line's own icon falls back on its group's (D14.6, `lineIcon`).
  const group = groups.find((g) => g.id === form.groupId);

  const nameField = (
    <FieldAnchor name="name">
      <TextField
        label={C.name}
        value={form.name}
        placeholder={editor?.placeholder}
        readOnly={readOnly}
        disabled={readOnly}
        errorText={errors.name ?? null}
        onChangeText={(name) => set({ name })}
      />
    </FieldAnchor>
  );
  const setKind = (kind: LineKind) =>
    set(formWithKind(form, kind, usablePots[0]?.id ?? null));
  const timing = timingOfKind(form.kind);
  const kindRadio = (
    <View style={stack}>
      <RadioGroup<LineGenre>
        legend={C.kind}
        // An existing line's group replaces _Changer_, which had TalkBack's
        // focus: it lands on the chosen genre (plan.md § Line editor).
        focusOnMount={order === "existing"}
        disabled={readOnly}
        options={LINE_GENRES}
        value={genreOfKind(form.kind)}
        onChange={(genre) => setKind(kindOfGenre(genre, form))}
      />
      <Reveal open={timing !== null} gap={gap}>
        {timing ? (
          <RadioGroup<ExpenseTiming>
            legend={TIMING_LEGEND}
            disabled={readOnly}
            options={EXPENSE_TIMINGS}
            value={timing}
            onChange={(when) => setKind(kindOfTiming(when))}
          />
        ) : null}
      </Reveal>
    </View>
  );
  const kindRow = inline ? (
    // The line editor's inline rows: _Genre_ is a field row (AS-09) that
    // opens the kinds in place, as _Changer_ does in a sheet.
    <FieldRow
      label={C.kind}
      value={LINE_KIND_LABELS[form.kind]}
      disabled={readOnly}
      onPress={() => setKindOpen(true)}
    />
  ) : (
    <KindRow
      kind={form.kind}
      disabled={readOnly}
      onChange={() => setKindOpen(true)}
    />
  );
  const kindField = (
    <CrossFade quiet value={kindOpen ? "radio" : "row"}>
      {kindOpen ? kindRadio : kindRow}
    </CrossFade>
  );
  const groupField = (
    <FieldAnchor key="group" name="groupId">
      <SelectField
        label={C.group}
        value={form.groupId === "" ? null : form.groupId}
        options={withNew(
          groups.map((g) => ({
            value: g.id as string,
            label: editor?.groupLabel(g) ?? g.name,
          })),
          C.newGroup,
          onNewGroup,
        )}
        errorText={errors.groupId ?? null}
        disabled={readOnly}
        onChange={(value) =>
          pickOrCreate(value, onNewGroup, (groupId) => set({ groupId }))
        }
      />
    </FieldAnchor>
  );
  const everyFew =
    form.frequency === "every2" ||
    form.frequency === "every3" ||
    form.frequency === "every6";
  const once = form.frequency === "once";
  const frequencyField =
    form.frequency === "weekly" ? (
      <FieldAnchor key="weekDay" name="weekDay">
        <SelectField
          label={C.weekDay}
          value={form.weekDay === null ? NO_DAY : String(form.weekDay)}
          options={WEEK_DAYS}
          errorText={errors.weekDay ?? null}
          disabled={readOnly}
          onChange={(day) =>
            set({ weekDay: day === NO_DAY ? null : Number(day) })
          }
        />
      </FieldAnchor>
    ) : form.frequency === "yearly" ? (
      <SelectField
        key="yearMonth"
        label={C.month}
        value={String(form.yearMonth)}
        options={MONTH_OF_YEAR}
        disabled={readOnly}
        onChange={(m) => set({ yearMonth: Number(m) })}
      />
    ) : everyFew || once ? (
      // One field for both: a second one leaving would take the anchor's
      // name away from the one that stays.
      <FieldAnchor key="month" name="anchorMonth">
        <SelectField<MonthKey>
          monthAnchor={current}
          label={once ? C.month : C.firstMonth}
          value={once ? form.onceMonth : form.firstMonth}
          options={months}
          errorText={errors.anchorMonth ?? null}
          disabled={readOnly}
          onChange={(m) => set(once ? { onceMonth: m } : { firstMonth: m })}
        />
      </FieldAnchor>
    ) : null;
  const scheduleFields = (
    <>
      {!editor ? (
        <>
          <FieldAnchor name="amount">
            <AmountField
              label={amountLabel ?? C.amount}
              value={form.amount}
              main
              disabled={readOnly}
              errorText={errors.amount ?? null}
              onChange={(amount, amountError) => set({ amount, amountError })}
            />
          </FieldAnchor>
          {afterAmount}
        </>
      ) : null}
      <FieldAnchor name="frequency">
        <SelectField<Frequency>
          label={editor ? PS.when : C.frequency}
          value={form.frequency}
          options={frequencyOptions(form.kind)}
          errorText={errors.frequency ?? null}
          disabled={readOnly}
          onChange={(frequency) =>
            // The day is a weekly line's only: cleared when it stops being one.
            set(
              frequency === "weekly"
                ? { frequency }
                : { frequency, weekDay: null },
            )
          }
        />
      </FieldAnchor>
      <Reveal open={frequencyField !== null} gap={gap}>
        {/* Another frequency's field fades in where the last one was. */}
        <RowMotion scope="frequency" own={false}>
          {frequencyField}
        </RowMotion>
      </Reveal>
      <Reveal open={dated} gap={gap}>
        {editor ? (
          editor.day
        ) : (
          <View style={styles.day}>
            <FieldAnchor name="dueDay">
              <TextField
                label={DAY_LABELS[form.kind] ?? C.debitedOn}
                value={form.dueDay}
                keyboardType="number-pad"
                maxLength={2}
                disabled={readOnly}
                supportingText={C.dayOfMonth}
                errorText={errors.dueDay ?? null}
                onChangeText={(dueDay) => set({ dueDay })}
              />
            </FieldAnchor>
          </View>
        )}
      </Reveal>
    </>
  );
  const potOptions = withNew(
    usablePots.map((p) => ({ value: p.id as string, label: p.name })),
    M.newPot,
    onNewPot,
  );
  // A line with no account of its own follows _Compte par défaut_, said as
  // such: another account's name there would be wrong, and couldn't be undone.
  const accountField =
    payingAccounts.length > 0 || onNewAccount ? (
      <SelectField
        label={C.account}
        value={form.defaultAccountId ?? DEFAULT}
        options={withNew(
          [
            { value: DEFAULT, label: C.defaultAccount },
            ...payingAccounts.map((a) => ({
              value: a.id as string,
              label: a.name,
            })),
          ],
          M.newAccount,
          onNewAccount,
        )}
        disabled={readOnly}
        onChange={(value) =>
          pickOrCreate(value, onNewAccount, (id) =>
            set({ defaultAccountId: id === DEFAULT ? null : id }),
          )
        }
      />
    ) : null;
  const savings = form.kind === "savings";
  const potField = (
    <FieldAnchor key="pot" name="potId">
      <SelectField
        label={C.toPot}
        value={form.potId}
        options={potOptions}
        errorText={errors.potId ?? null}
        disabled={readOnly || potOptions.length === 0}
        onChange={(value) =>
          pickOrCreate(value, onNewPot, (potId) => set({ potId }))
        }
      />
    </FieldAnchor>
  );
  const bills = (
    <Reveal open={form.kind === "bill"} gap={gap}>
      <View style={stack}>
        <Switch
          label={C.subscription}
          checked={form.subscription}
          disabled={readOnly}
          onChange={(subscription) => set({ subscription })}
        />
        {onShowSubscriptions ? (
          <View style={styles.more}>
            <Button
              variant="text"
              label={C.seeAllSubscriptions}
              onPress={onShowSubscriptions}
            />
          </View>
        ) : null}
        <Switch
          label={C.paidFromPot}
          checked={form.paidFromPotId !== null}
          disabled={readOnly || potOptions.length === 0}
          onChange={(on) => {
            // No pot yet: made first, then the switch is on with it.
            if (on && usablePots.length === 0)
              onNewPot?.((paidFromPotId) => set({ paidFromPotId }));
            else
              set({ paidFromPotId: on ? (usablePots[0]?.id ?? null) : null });
          }}
        />
        <Reveal open={form.paidFromPotId !== null} gap={gap}>
          <SelectField
            label={C.pot}
            value={form.paidFromPotId}
            options={potOptions}
            disabled={readOnly}
            onChange={(value) =>
              pickOrCreate(value, onNewPot, (paidFromPotId) =>
                set({ paidFromPotId }),
              )
            }
          />
        </Reveal>
      </View>
    </Reveal>
  );
  if (editor)
    return (
      <>
        {editor.amount}
        {afterAmount}
        {/* The lock's `.picks`: rows on each other, so each is centred
            between its two hairlines (FX-05). */}
        <View testID="line-fields" style={styles.inline}>
          {order === "new" ? nameField : null}
          {scheduleFields}
          <Reveal open={dated}>
            <SelectField
              label={PS.recorded}
              value={form.automatic ? "auto" : "manual"}
              options={[
                { value: "auto", label: PS.recordedAuto },
                { value: "manual", label: PS.recordedManual },
              ]}
              disabled={readOnly}
              onChange={(v) => set({ automatic: v === "auto" })}
            />
          </Reveal>
          <RowMotion scope="pot-or-group" own={false}>
            {savings ? potField : groupField}
          </RowMotion>
          <View ref={more.row} testID="line-more" collapsable={false}>
            {editor.more}
          </View>
          <Unfold
            open={moreOpen}
            onOpened={(tall) => {
              // A refused save opened it: that one goes to the field.
              if (!Object.values(errors).some(Boolean)) more.scroll(tall);
            }}
          >
            <View>
              {order === "existing" ? nameField : null}
              <Reveal open={savings}>{groupField}</Reveal>
              <Reveal open={group !== undefined}>
                {group ? (
                  <LineIconField
                    value={form.icon}
                    groupIcon={group.icon}
                    name={form.name}
                    disabled={readOnly}
                    onChange={(icon) => set({ icon })}
                  />
                ) : null}
              </Reveal>
              <Reveal open={!once}>
                <View>
                  <SelectField<MonthKey>
                    monthAnchor={current}
                    label={C.from}
                    value={form.startMonth}
                    options={months}
                    disabled={readOnly}
                    onChange={(startMonth) => set({ startMonth })}
                  />
                  <FieldAnchor name="endMonth">
                    <SelectField<string>
                      label={C.until}
                      monthAnchor={current}
                      value={form.endMonth ?? NO_END}
                      options={[{ value: NO_END, label: C.noEnd }, ...months]}
                      errorText={errors.endMonth ?? null}
                      disabled={readOnly}
                      onChange={(m) =>
                        set({ endMonth: m === NO_END ? null : (m as MonthKey) })
                      }
                    />
                  </FieldAnchor>
                </View>
              </Reveal>
              {bills}
              <Reveal open={form.kind === "spending"}>
                <Switch
                  label={C.rollover}
                  checked={form.rollover}
                  disabled={readOnly}
                  onChange={(rollover) => set({ rollover })}
                />
              </Reveal>
              {accountField}
              <SelectField<LineKind>
                label={C.kind}
                value={form.kind}
                options={(Object.keys(LINE_KIND_LABELS) as LineKind[]).map(
                  (value) => ({ value, label: LINE_KIND_LABELS[value] }),
                )}
                disabled={readOnly}
                onChange={setKind}
              />
            </View>
          </Unfold>
        </View>
      </>
    );
  return (
    // Inline rows sit on each other, a hairline apart (RC28, AP-07).
    <View testID="line-fields" style={stack}>
      {order === "existing" ? (
        <>
          {scheduleFields}
          {nameField}
          {kindField}
          {groupField}
        </>
      ) : (
        <>
          {nameField}
          {kindField}
          {groupField}
          {scheduleFields}
        </>
      )}
      <Reveal open={savings} gap={gap}>
        {potField}
      </Reveal>
      {bills}
      {/* One block: `Unfold` opens with the gap over its fields. */}
      <View>
        <View style={styles.more}>
          <Button
            variant="text"
            icon={moreOpen ? "expand_less" : "expand_more"}
            label={C.moreOptions}
            onPress={() => onMoreOpen(!moreOpen)}
          />
        </View>
        <Unfold open={moreOpen}>
          <View style={[stack, { paddingTop: gap }]}>
            <Reveal open={!once} gap={gap}>
              <View style={stack}>
                <SelectField<MonthKey>
                  monthAnchor={current}
                  label={C.from}
                  value={form.startMonth}
                  options={months}
                  disabled={readOnly}
                  onChange={(startMonth) => set({ startMonth })}
                />
                <FieldAnchor name="endMonth">
                  <SelectField<string>
                    label={C.until}
                    monthAnchor={current}
                    value={form.endMonth ?? NO_END}
                    options={[{ value: NO_END, label: C.noEnd }, ...months]}
                    errorText={errors.endMonth ?? null}
                    disabled={readOnly}
                    onChange={(m) =>
                      set({ endMonth: m === NO_END ? null : (m as MonthKey) })
                    }
                  />
                </FieldAnchor>
              </View>
            </Reveal>
            <Reveal open={dated} gap={gap}>
              <Switch
                label={C.automatic}
                supportingText={C.automaticHelp}
                checked={form.automatic}
                disabled={readOnly}
                onChange={(automatic) => set({ automatic })}
              />
            </Reveal>
            <Reveal open={form.kind === "spending"} gap={gap}>
              <Switch
                label={C.rollover}
                checked={form.rollover}
                disabled={readOnly}
                onChange={(rollover) => set({ rollover })}
              />
            </Reveal>
            {accountField}
          </View>
        </Unfold>
      </View>
    </View>
  );
}

/**
 * _Plus d’options_ comes into view as it opens, its row staying in sight
 * (`revealBy`): smoothly, at once when motion is reduced. `row` is the row
 * that opens it. In a sheet nothing scrolls: the screen is behind it.
 */
function useScrollToOptions() {
  const screen = useContext(ScreenScrollContext);
  const reduced = useReducedMotion();
  const row = useRef<HostInstance | null>(null);
  const scroll = (tall: number) => {
    const view = screen?.scroller.current;
    if (!screen || !view) return;
    view.measureInWindow((_x, viewTop, _w, viewHeight) => {
      row.current?.measureInWindow((_rx, top, _rw, height) => {
        const by = revealBy({
          top,
          height: height + tall,
          viewTop,
          viewHeight,
          clearance: 0,
        });
        if (by > 0)
          view.scrollTo({ y: screen.scrollY.get() + by, animated: !reduced });
      });
    });
  };
  return { row, scroll };
}

/**
 * An existing line's _Genre_, one row (plan.md § Line editor): the label
 * above, the kind's name (`bodyLarge`), and the text button _Changer_, which
 * opens the radio groups in place. TalkBack: _Genre : Dépense à date fixe_, then _Changer
 * le genre_.
 */
function KindRow({
  kind,
  disabled,
  onChange,
}: {
  kind: LineKind;
  disabled: boolean;
  onChange: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View>
      <Text
        importantForAccessibility="no"
        style={[textStyle("labelLarge"), { color: colors.onSurface }]}
      >
        {C.kind}
      </Text>
      <View style={styles.kindRow}>
        <Text
          accessibilityLabel={`${C.kind}${NBSP}: ${LINE_KIND_LABELS[kind]}`}
          style={[
            fieldValueStyle(),
            styles.kindName,
            { color: colors.onSurface },
          ]}
        >
          {LINE_KIND_LABELS[kind]}
        </Text>
        <Button
          variant="text"
          flush="end"
          label={C.change}
          accessibilityLabel={C.changeKind}
          disabled={disabled}
          onPress={onChange}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space[4] },
  inline: { gap: 0 },
  kindRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
  kindName: { flex: 1 },
  day: { maxWidth: space[20] * 2 },
  // The text button's icon on the fields' edge (its 16dp padding before it).
  more: { alignItems: "flex-start", marginStart: -space[4] },
});

// Step 5, _Lignes_ (setup.md § Step 5): the groups with their lines, each
// group's _Ajouter une ligne_ opening the quick line form in a sheet (with
// _Enregistrer et ajouter_ to chain lines), a line opening the same form to
// edit it; the current month's margin under the list, sticky with the
// buttons, updating as lines go in. Optional, but without income a note
// says what follows.
import {
  editorSummary,
  type Group,
  type Line,
  monthWords,
  newId,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { useMemo, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { api } from "@/data/api";
import { refresh } from "@/data/sync";
import { textStyle } from "../../fonts";
import { addLineIn, PLAN_COPY } from "../../plan/copy";
import { createOrPatch } from "../../plan/create-or-patch";
import { FormError } from "../../plan/FormError";
import { FormSheet, SheetButton } from "../../plan/FormSheet";
import { invalidAnnouncement, invalidFields } from "../../plan/form-errors";
import { GroupAvatar } from "../../plan/GroupAvatar";
import { EmptyGroup } from "../../plan/GroupHeader";
import { kindForGroup } from "../../plan/group-style";
import { LineFields } from "../../plan/LineFields";
import {
  emptyLineForm,
  formChanged,
  type LineErrors,
  type LineField,
  type LineForm,
  lineBody,
  lineFormFromLine,
  validateLineForm,
} from "../../plan/line-form";
import { PlanLineRow } from "../../plan/PlanLineRow";
import { planView } from "../../plan/plan-data";
import { writeErrorMessage } from "../../plan/useOnline";
import { MoneyText } from "../../pocket/MoneyText";
import { Button } from "../../system/Button";
import { haptic } from "../../system/haptics";
import { useTheme } from "../../theme";
import { SETUP_COPY as C, marginIn } from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";

type Editing =
  | { kind: "new"; group: Group; round: number }
  | { kind: "line"; line: Line };

const FIELD_ORDER: readonly LineField[] = [
  "name",
  "groupId",
  "amount",
  "frequency",
  "weekDay",
  "anchorMonth",
  "dueDay",
  "potId",
  "endMonth",
];

export function LinesStep() {
  const { colors } = useTheme();
  const { data, ctx, current } = useSetup();
  const { busy, advance, errorBox } = useSetupNav();
  const [editing, setEditing] = useState<Editing | null>(null);
  const view = useMemo(
    () => planView(current, ctx, { reveal: true }),
    [current, ctx],
  );
  const hasIncome = data.lines.some(
    (l) => l.kind === "income" && l.archivedAt === null,
  );
  const options = { month: current, current };

  return (
    <StepLayout
      errorBox={errorBox}
      bottom={
        <>
          <View accessibilityLiveRegion="polite" style={styles.margin}>
            <View style={styles.marginRow}>
              <Text
                style={[
                  textStyle("titleSmall"),
                  styles.marginLabel,
                  { color: colors.onSurface },
                ]}
              >
                {marginIn(monthWords(current, current))}
              </Text>
              <MoneyText
                cents={view.summary.margin}
                kind="planned"
                amountStyle="title"
              />
            </View>
            {hasIncome ? null : (
              <Text
                style={[
                  textStyle("bodyMedium"),
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {C.noIncome}
              </Text>
            )}
          </View>
          <StepButtons
            busy={busy}
            onSkip={() => void advance("skip")}
            onContinue={() => void advance("continue")}
          />
        </>
      }
    >
      <View style={styles.groups}>
        {view.sections
          .filter((s) => s.group.archivedAt === null)
          .map((section) => (
            <View key={section.group.id}>
              <View style={styles.groupHead}>
                <GroupAvatar group={section.group} size="chip" />
                <Text
                  accessibilityRole="header"
                  numberOfLines={1}
                  style={[
                    textStyle("titleSmall"),
                    styles.groupName,
                    { color: colors.onSurface },
                  ]}
                >
                  {section.group.name}
                </Text>
              </View>
              {section.lines.length === 0 ? (
                <EmptyGroup text={PLAN_COPY.emptyGroup} />
              ) : null}
              {section.lines.map((p, j) => (
                <PlanLineRow
                  key={p.line.id}
                  planned={p}
                  group={section.group}
                  options={options}
                  divider={j < section.lines.length - 1}
                  onPress={() => setEditing({ kind: "line", line: p.line })}
                />
              ))}
              <View
                style={
                  section.lines.length > 0
                    ? styles.addLine
                    : styles.addLineEmpty
                }
              >
                <Button
                  variant="text"
                  icon="add"
                  label={C.addLine}
                  accessibilityLabel={addLineIn(section.group.name)}
                  onPress={() =>
                    setEditing({ kind: "new", group: section.group, round: 0 })
                  }
                />
              </View>
            </View>
          ))}
      </View>
      {editing ? (
        <QuickLineSheet
          key={
            editing.kind === "new"
              ? `new-${editing.group.id}-${editing.round}`
              : `${editing.line.id}-${editing.line.updatedAt}`
          }
          editing={editing}
          onClose={() => setEditing(null)}
          onAgain={() =>
            editing.kind === "new"
              ? setEditing({ ...editing, round: editing.round + 1 })
              : setEditing(null)
          }
        />
      ) : null}
    </StepLayout>
  );
}

/** The quick line form (plan.md § Line editor, in a sheet during setup). */
function QuickLineSheet({
  editing,
  onClose,
  onAgain,
}: {
  editing: Editing;
  onClose: () => void;
  /** After _Enregistrer et ajouter_: a fresh form in the same group. */
  onAgain: () => void;
}) {
  const { colors } = useTheme();
  const { data, current, rules, online } = useSetup();
  const line = editing.kind === "line" ? editing.line : null;
  const [start] = useState<LineForm>(() =>
    editing.kind === "line"
      ? lineFormFromLine(editing.line)
      : emptyLineForm({
          groupId: editing.group.id,
          kind: kindForGroup(editing.group),
          startMonth: current,
          defaultAccountId: data.settings.defaultAccountId,
        }),
  );
  const [form, setForm] = useState(start);
  const [errors, setErrors] = useState<LineErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState<"save" | "again" | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [lineId] = useState(() => line?.id ?? newId());
  const last = useRef<() => void>(() => {});

  const update = (patch: Partial<LineForm>) => {
    if (saving) return;
    const next = { ...form, ...patch };
    setForm(next);
    if (submitted) {
      const result = validateLineForm(next);
      setErrors(result.ok ? {} : result.errors);
    }
  };

  const summary =
    form.amount !== null
      ? editorSummary(
          {
            ...lineBody(form),
            amount: form.amount,
            dueDay: Number.parseInt(form.dueDay, 10) || null,
          } as unknown as Parameters<typeof editorSummary>[0],
          { month: current, current, rules },
        )
      : null;

  const save = async (again: boolean, close: () => void) => {
    if (saving) return;
    last.current = () => void save(again, close);
    setFormError(null);
    if (!online) {
      setFormError(C.offline);
      return;
    }
    const result = validateLineForm(form);
    setSubmitted(true);
    if (!result.ok) {
      haptic("reject");
      setErrors(result.errors);
      const wrong = invalidFields(FIELD_ORDER, result.errors);
      if (wrong.includes("endMonth")) setMoreOpen(true);
      const said = invalidAnnouncement(wrong.length);
      if (said) AccessibilityInfo.announceForAccessibility(said);
      return;
    }
    setErrors({});
    setSaving(again ? "again" : "save");
    try {
      const body = result.body;
      if (line) {
        await api.linesPatch({ params: { id: line.id }, body });
      } else {
        await createOrPatch({
          id: lineId,
          list: async () => (await api.linesList()).lines,
          create: () => api.linesCreate({ body: { ...body, id: lineId } }),
          patch: () => api.linesPatch({ params: { id: lineId }, body }),
        });
      }
      haptic("confirm");
      await refresh().catch(() => {});
      if (again) onAgain();
      else close();
    } catch (error) {
      setFormError(writeErrorMessage(error));
    } finally {
      setSaving(null);
    }
  };

  return (
    <FormSheet
      title={line ? line.name : C.newLine}
      dirty={formChanged(start, form) && saving === null}
      onClose={onClose}
      action={(close) => (
        <View style={styles.actions}>
          {line ? null : (
            <Button
              variant="tonal"
              label={C.saveAndAdd}
              fullWidth
              loading={saving === "again"}
              disabled={saving === "save"}
              onPress={() => void save(true, close)}
            />
          )}
          <SheetButton
            label={C.save}
            loading={saving === "save"}
            disabled={saving === "again"}
            onPress={() => void save(false, close)}
          />
        </View>
      )}
    >
      {summary ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[textStyle("bodyLarge"), { color: colors.onSurfaceVariant }]}
        >
          {summary}
        </Text>
      ) : null}
      <FormError
        message={formError}
        icon={formError === C.offline ? "cloud_off" : "error"}
        onRetry={() => last.current()}
      />
      <LineFields
        form={form}
        update={update}
        errors={errors}
        readOnly={saving !== null}
        groups={data.groups.filter((g) => g.archivedAt === null)}
        accounts={data.accounts}
        pots={data.pots}
        current={current}
        moreOpen={moreOpen}
        onMoreOpen={setMoreOpen}
      />
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  groups: { marginHorizontal: -space[4], gap: space[4] },
  groupHead: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    paddingHorizontal: space[4],
    gap: space[2],
  },
  groupName: { flex: 1 },
  // The icon on the line names (16 + 40 + 16), or on the group name
  // (16 + 24 + 8) with no lines; the button's 16dp padding before it.
  addLine: {
    alignItems: "flex-start",
    paddingStart: space[4] + size.avatar + space[4] - space[4],
  },
  addLineEmpty: {
    alignItems: "flex-start",
    paddingStart: space[4] + size.avatarChip + space[2] - space[4],
  },
  margin: { gap: space[1] },
  marginRow: { flexDirection: "row", alignItems: "baseline", gap: space[2] },
  marginLabel: { flex: 1 },
  actions: { gap: space[2] },
});

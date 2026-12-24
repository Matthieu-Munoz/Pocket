// Step 5, _Lignes_ (setup.md § Step 5): the groups with their lines, a
// yearly line not due this month among them with its amount and month
// (_350 € · en juillet_, counted nowhere; audit S3), each group's quiet
// _Ajouter une ligne_ opening the quick line form in a sheet (with
// _Enregistrer et ajouter_ to chain lines; the new-line field order), a
// line opening the same form to edit it, or to take it away (_Supprimer_, with
// _Annuler_; asked first when it already has operations); a full month's margin in a
// result strip pinned above the buttons, updating as lines go in, in words
// below zero (audit S4). Optional, but without income a note says what
// follows.
import {
  editorSummary,
  formatMoney,
  type Group,
  type Line,
  lineMeta,
  newId,
  notDueAmountText,
  spokenLineLabel,
  startingKind,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { useMemo, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { textStyle } from "../../fonts";
import { addLineIn, PLAN_COPY } from "../../plan/copy";
import { createOrPatch } from "../../plan/create-or-patch";
import { invalidAnnouncement, invalidFields } from "../../plan/form-errors";
import { LineFields } from "../../plan/LineFields";
import {
  emptyLineForm,
  formChanged,
  LINE_FIELD_ORDER,
  type LineErrors,
  type LineForm,
  lineBody,
  lineFormFromLine,
  validateLineForm,
} from "../../plan/line-form";
import { PlanBar } from "../../plan/PlanBar";
import { countLineOperations } from "../../plan/plan-actions";
import {
  deleteLineBody,
  deleteLineTitle,
  marginStrip,
} from "../../plan/plan-copy";
import { planView } from "../../plan/plan-data";
import { localApi as api } from "../../plan/pocket-store";
import { writeErrorMessage } from "../../plan/useOnline";
import { GroupAvatar } from "../../pocket/GroupAvatar";
import { ResultStrip } from "../../pocket/ResultStrip";
import { Button } from "../../system/Button";
import { ConfirmDialog } from "../../system/ConfirmDialog";
import { useValueFade } from "../../system/CrossFade";
import { FormError } from "../../system/FormError";
import { FormSheet, SheetButton } from "../../system/FormSheet";
import { haptic } from "../../system/haptics";
import { Reveal } from "../../system/Reveal";
import { RowMotion } from "../../system/RowMotion";
import { useTheme } from "../../theme";
import { SETUP_COPY as C } from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { RemoveButton, useRemoval } from "../removal";
import { removeLine } from "../writes";

type Editing =
  | { kind: "new"; group: Group; round: number }
  | { kind: "line"; line: Line };

export function LinesStep() {
  const { colors } = useTheme();
  const { data, ctx, current } = useSetup();
  const { busy, advance, errorBox } = useSetupNav();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [asked, setAsked] = useState<{ line: Line; count: number } | null>(
    null,
  );
  const removal = useRemoval();
  const remove = (line: Line, asked = false) =>
    void removal(
      PLAN_COPY.lineDeleted,
      () => removeLine(api, line, data.overrides),
      asked,
    );
  const askRemove = (line: Line) => {
    const count = countLineOperations(data.transactions, line.id);
    if (count > 0) setAsked({ line, count });
    else remove(line);
  };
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
          <View style={styles.margin}>
            <ResultStrip
              {...marginStrip(view.summary.margin, C.margin)}
              kind="planned"
            />
            <Reveal open={!hasIncome} gap={styles.margin.gap}>
              <Text
                style={[
                  textStyle("bodyMedium"),
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {C.noIncome}
              </Text>
            </Reveal>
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
        <RowMotion scope="groups" gap={styles.groups.gap}>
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
                <View style={styles.bars}>
                  <RowMotion scope={section.group.id} gap={styles.bars.gap}>
                    {section.rows.length === 0 ? (
                      <Text
                        key="empty"
                        style={[
                          textStyle("bodyMedium"),
                          { color: colors.onSurfaceVariant },
                        ]}
                      >
                        {PLAN_COPY.emptyGroup}
                      </Text>
                    ) : null}
                    {section.rows.map(({ planned: p, notDue }, j) => {
                      const row = notDue ? { notDue } : undefined;
                      const cents = p.planned + p.carried;
                      const most = Math.max(
                        1,
                        ...section.rows.map(
                          (r) => r.planned.planned + r.planned.carried,
                        ),
                      );
                      return (
                        // Plan's own bar (AP-20): the same line as on the board.
                        <PlanBar
                          key={p.line.id}
                          group={section.group}
                          name={p.line.name}
                          hint={lineMeta(p, options, row).text}
                          amount={
                            notDue
                              ? notDueAmountText(cents, notDue.dueMonth)
                              : formatMoney(cents)
                          }
                          spoken={spokenLineLabel(p, options, row)}
                          level={notDue ? 0 : cents / most}
                          outline={!!notDue}
                          first={j === 0}
                          last={j === section.rows.length - 1}
                          onPress={() =>
                            setEditing({ kind: "line", line: p.line })
                          }
                        />
                      );
                    })}
                  </RowMotion>
                </View>
                <View
                  style={
                    section.rows.length > 0
                      ? styles.addLine
                      : styles.addLineEmpty
                  }
                >
                  <Button
                    variant="text"
                    tone="muted"
                    icon="add"
                    label={C.addLine}
                    accessibilityLabel={addLineIn(section.group.name)}
                    onPress={() =>
                      setEditing({
                        kind: "new",
                        group: section.group,
                        round: 0,
                      })
                    }
                  />
                </View>
              </View>
            ))}
        </RowMotion>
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
          onRemove={askRemove}
        />
      ) : null}
      {/* Once the sheet is gone: never a dialog over a sheet. */}
      {asked && !editing ? (
        <ConfirmDialog
          title={deleteLineTitle(asked.line.name)}
          body={deleteLineBody(asked.count)}
          confirm={PLAN_COPY.remove}
          destructive
          cancel={PLAN_COPY.cancel}
          onClose={() => setAsked(null)}
          onConfirm={() => {
            setAsked(null);
            remove(asked.line, true);
          }}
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
  onRemove,
}: {
  editing: Editing;
  onClose: () => void;
  /** After _Enregistrer et ajouter_: a fresh form in the same group. */
  onAgain: () => void;
  onRemove: (line: Line) => void;
}) {
  const { colors } = useTheme();
  const { data, current, rules } = useSetup();
  const line = editing.kind === "line" ? editing.line : null;
  const [start] = useState<LineForm>(() =>
    editing.kind === "line"
      ? lineFormFromLine(editing.line)
      : emptyLineForm({
          groupId: editing.group.id,
          ...startingKind(editing.group),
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
          { month: current, current, rules, accounts: data.accounts },
        )
      : null;
  const summaryFade = useValueFade(summary ?? undefined);

  const save = async (again: boolean, close: () => void) => {
    if (saving) return;
    last.current = () => void save(again, close);
    setFormError(null);
    const result = validateLineForm(form);
    setSubmitted(true);
    if (!result.ok) {
      haptic("reject");
      setErrors(result.errors);
      const wrong = invalidFields(LINE_FIELD_ORDER.new, result.errors);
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
      if (again) onAgain();
      else close();
    } catch (error) {
      haptic("reject");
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
          {line ? (
            <RemoveButton
              disabled={saving !== null}
              onPress={() => {
                close();
                onRemove(line);
                return true;
              }}
            />
          ) : (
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
      <Reveal open={Boolean(summary)} gap={space[4]}>
        <Animated.View style={summaryFade}>
          <Text
            accessibilityLiveRegion="polite"
            style={[textStyle("bodyLarge"), { color: colors.onSurfaceVariant }]}
          >
            {summary}
          </Text>
        </Animated.View>
      </Reveal>
      <FormError
        gap={space[4]}
        message={formError}
        icon="error"
        onRetry={() => last.current()}
      />
      <LineFields
        order="new"
        isNew={!line}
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
        focusFirst={line ? undefined : "name"}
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
  bars: { gap: space.half, paddingHorizontal: space[4] },
  // The button's text on the bars' names (16 + 12 + 20 + 10), or on the
  // group name (16 + 24 + 8) with no lines; its 16dp padding before it.
  addLine: {
    alignItems: "flex-start",
    paddingStart:
      space[4] + space[3] + size.iconDense + space[2] + space.half - space[4],
  },
  addLineEmpty: {
    alignItems: "flex-start",
    paddingStart: space[4] + size.avatarChip + space[2] - space[4],
  },
  margin: { gap: space[1] },
  actions: { gap: space[2] },
});

// The line that wasn't there, made over the operation (patterns § Pickers:
// _its editor opens over the draft, and what it makes comes back chosen_;
// LG-17, LG-60): the plan's own fields in a form sheet, as setup's quick
// line. It opens once the line sheet is gone, never inside it.
import {
  type Id,
  type MonthKey,
  type NewLineStart,
  newId,
  type PlanAheadStart,
  UNDATED_COPY,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useMemo, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { accountsFrom } from "@/data/accounts-data";
import type { LocalData } from "@/data/view";
import { writes } from "../home/writes";
import { PLAN_COPY } from "../plan/copy";
import { invalidAnnouncement, invalidFields } from "../plan/form-errors";
import { LineFields } from "../plan/LineFields";
import {
  emptyLineForm,
  formChanged,
  LINE_FIELD_ORDER,
  type LineErrors,
  type LineForm,
  validateLineForm,
} from "../plan/line-form";
import { onceForm } from "../plan/purchase-prefill";
import { writeErrorMessage } from "../plan/useOnline";
import { FormError } from "../system/FormError";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { haptic } from "../system/haptics";

/** What was typed in Add, and the account it was to be paid from. */
export type PlanAhead = PlanAheadStart & { accountId: Id | null };

export function NewLineSheet({
  start,
  data,
  current,
  onMade,
  onClose,
}: {
  /** `undated`: the purchase planned from Add (_à prévoir…_). */
  start: NewLineStart | PlanAhead;
  data: LocalData;
  /** The current budget month: the month lists are around it. */
  current: MonthKey;
  /** The line is made; the sheet is leaving. */
  onMade: (lineId: Id) => void;
  onClose: () => void;
}) {
  const [first] = useState<LineForm>(() =>
    "undated" in start
      ? onceForm({ ...start, kind: "once", month: start.startMonth })
      : {
          ...emptyLineForm({
            groupId: start.groupId ?? "",
            kind: start.kind,
            startMonth: start.startMonth,
            defaultAccountId: data.settings.defaultAccountId,
          }),
          name: start.name,
          dueDay: start.dueDay === null ? "" : String(start.dueDay),
        },
  );
  const [form, setForm] = useState(first);
  const [errors, setErrors] = useState<LineErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  // One line for one opening, whatever is pressed.
  const [id] = useState(newId);
  const writing = useRef(false);
  const again = useRef<() => void>(() => {});
  const made = useRef(false);

  const money = useMemo(() => accountsFrom(data, true), [data]);

  const update = (patch: Partial<LineForm>) => {
    if (writing.current) return;
    const next = { ...form, ...patch };
    setForm(next);
    if (!submitted) return;
    const result = validateLineForm(next);
    setErrors(result.ok ? {} : result.errors);
  };

  const save = async (close: () => void) => {
    if (writing.current) return;
    again.current = () => void save(close);
    setFormError(null);
    setSubmitted(true);
    const result = validateLineForm(form);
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
    writing.current = true;
    setSaving(true);
    try {
      await writes.run<"line.create">({
        type: "line.create",
        body: { ...result.body, id },
      });
      haptic("confirm");
      made.current = true;
      close();
    } catch (error) {
      haptic("reject");
      setFormError(writeErrorMessage(error));
      writing.current = false;
      setSaving(false);
    }
  };

  return (
    <FormSheet
      title={"undated" in start ? UNDATED_COPY.newTitle : PLAN_COPY.newLine}
      dirty={formChanged(first, form) && !saving}
      saving={saving}
      onClose={() => {
        onClose();
        // Chosen once the sheet is gone: in a new operation that saves it.
        if (made.current) onMade(id);
      }}
      action={(close) => (
        <SheetButton
          label={PLAN_COPY.save}
          loading={saving}
          onPress={() => void save(close)}
        />
      )}
    >
      <FormError
        message={formError}
        gap={space[4]}
        onRetry={() => again.current()}
      />
      <LineFields
        order="new"
        form={form}
        update={update}
        errors={errors}
        readOnly={saving}
        groups={data.groups.filter((g) => g.archivedAt === null)}
        accounts={money.accounts}
        pots={money.pots}
        current={current}
        moreOpen={moreOpen}
        onMoreOpen={setMoreOpen}
        focusFirst={
          first.name.trim() === ""
            ? "name"
            : first.amount === null
              ? "amount"
              : undefined
        }
      />
    </FormSheet>
  );
}

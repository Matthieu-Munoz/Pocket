"use client";
import {
  type Cents,
  type CommandInput,
  capitalize,
  dayOrdinal,
  type Id,
  type IsoDate,
  inputOfMonth,
  type LocalState,
  MAX_CENTS,
  type MonthInput,
  type MonthKey,
  monthName,
  monthWords,
  type PlanPocket,
  parseMonthKey,
  planPocket,
  runCommand,
  withDe,
} from "@pocket/shared";
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Tray } from "@/ui/objects/tray";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Chevron, DisclosurePanel } from "@/ui/system/disclosure";
import { ICON_END, ICON_END_BELOW_LARGE } from "@/ui/system/header-end";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuSection } from "@/ui/system/menu";
import { MoneyField, type MoneyFieldProps } from "@/ui/system/money-field";
import {
  formatMoneyInput,
  readMoneyInput,
} from "@/ui/system/money-field-logic";
import { usePressKey } from "@/ui/system/press-key";
import { Reveal } from "@/ui/system/reveal";
import { SegmentedButtons } from "@/ui/system/segmented-buttons";
import { reducedMotion, settled } from "@/ui/system/web-motion";
import styles from "./editor.module.css";

export type EditorPreviewProps = {
  input?: MonthInput;
  today?: IsoDate;
  onPreview?: (pocket: PlanPocket | null) => void;
  onDirtyChange?: (dirty: boolean) => void;
};

export const DAYS = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: `le ${dayOrdinal(i + 1)}`,
}));

export function EditorHeader({
  title,
  menu,
  close,
}: {
  title: string;
  menu?: MenuSection[];
  close: () => void;
}) {
  return (
    <div className={styles.header}>
      <IconButton
        icon="arrow_back"
        label="Retour au plan"
        onClick={close}
        className="-ms-2 large:hidden"
      />
      <h2 tabIndex={-1}>{title}</h2>
      {menu?.some((s) => s.items.length > 0) ? (
        <Menu sections={menu} className={ICON_END_BELOW_LARGE} />
      ) : null}
      <IconButton
        icon="close"
        label="Fermer"
        onClick={close}
        className={cx(ICON_END, "max-large:hidden")}
      />
    </div>
  );
}

/**
 * An editor form's keys: Escape leaves; Enter in a field saves, and while
 * the button is greyed for want of an amount (`missing`), which stops the
 * browser's own submit, still asks for it, so the form says what is wrong.
 */
export const editorKeys =
  (onEscape: () => void, missing: boolean) =>
  (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      onEscape();
    } else if (
      missing &&
      event.key === "Enter" &&
      event.target instanceof HTMLInputElement &&
      // A dialog opened over the form (its icon's) keeps its own Enter.
      event.target.closest("dialog, form") === event.currentTarget
    ) {
      event.preventDefault();
      event.currentTarget.requestSubmit();
    }
  };

/** Snap to the next tick, preserving cents between deliberate steps. */
export function steppedAmount(value: Cents, sign: 1 | -1): Cents {
  const step =
    value >= 50000 ? 1000 : value >= 10000 ? 500 : value > 2000 ? 100 : 50;
  return sign === 1
    ? Math.min(MAX_CENTS, (Math.floor(value / step) + 1) * step)
    : Math.max(0, (Math.ceil(value / step) - 1) * step);
}

function StepButton({
  sign,
  disabled,
  onClick,
}: {
  sign: 1 | -1;
  disabled: boolean;
  onClick: () => void;
}) {
  const { pressed, ...keys } = usePressKey();
  return (
    <button
      type="button"
      aria-label={sign === 1 ? "Augmenter" : "Diminuer"}
      disabled={disabled}
      className={cx(
        "press press-base-key press-animate touch-target relative disabled:opacity-40",
        pressed && "press-down",
      )}
      {...keys}
      onClick={onClick}
    >
      {sign === 1 ? "+" : "−"}
    </button>
  );
}

export function EditorAmount({
  step = false,
  ...field
}: Omit<MoneyFieldProps, "step"> & { step?: boolean }) {
  // What a refused paste left on screen: worth nothing to the form, and
  // where a step goes on from.
  const [kept, setKept] = useState<Cents | null>(null);
  if (kept !== null && field.value !== null) setKept(null);
  const value = field.value ?? kept ?? 0;
  return (
    <div className={styles.amount} data-long={value >= 10_000_000}>
      <MoneyField
        {...field}
        onValueChange={(cents, error, typed) => {
          const read = typed.refused ? readMoneyInput(typed.text) : null;
          setKept(read && "cents" in read ? read.cents : null);
          field.onValueChange(cents, error, typed);
        }}
        hint="0"
        hintAtRest
      />
      {step ? (
        <div className={styles.steps}>
          {([-1, 1] as const).map((sign) => {
            const next = steppedAmount(value, sign);
            return (
              <StepButton
                key={sign}
                sign={sign}
                disabled={
                  Boolean(field.readOnly) ||
                  value === next ||
                  (!field.allowZero && next === 0)
                }
                onClick={() =>
                  field.onValueChange(next, null, {
                    text: formatMoneyInput(next),
                    refused: false,
                  })
                }
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/**
 * _Plus d’options_ (plan.expand.reveal-plus-doptions-or-montants-differents).
 * Opened on a field to correct, it brings that field into view once the
 * panel has its height.
 */
export function EditorMore({
  open,
  setOpen,
  children,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  children: ReactNode;
}) {
  const id = useId();
  const was = useRef(open);
  useEffect(() => {
    const opened = open && !was.current;
    was.current = open;
    const panel = document.getElementById(id);
    if (!opened || !panel) return;
    let live = true;
    void settled(panel).then(() => {
      const field = document.activeElement;
      if (live && field && panel.contains(field))
        field.scrollIntoView({
          block: "nearest",
          behavior: reducedMotion() ? "instant" : "smooth",
        });
    });
    return () => {
      live = false;
    };
  }, [open, id]);
  return (
    <>
      <button
        type="button"
        aria-controls={id}
        aria-expanded={open}
        className="flex min-h-12 w-full items-center justify-between text-left font-semibold text-primary"
        onClick={() => setOpen(!open)}
      >
        Plus d’options
        <Chevron open={open} size={24} />
      </button>
      <DisclosurePanel id={id} open={open}>
        {children}
      </DisclosurePanel>
    </>
  );
}

type TrayProps = {
  formId: string;
  month: MonthKey;
  current: MonthKey;
  pocket: PlanPocket | null;
  displayPocket?: PlanPocket;
  onPreview?: EditorPreviewProps["onPreview"];
  only?: boolean;
  setOnly?: (only: boolean) => void;
  zero?: boolean;
  /** The month's margin over the buttons; setup's step footer has its own. */
  margin?: boolean;
  saving: boolean;
  add?: boolean;
  cancel: () => void;
  /** _Enregistrer et ajouter_ (setup step 5): saves, then a fresh form. */
  again?: () => void;
  disabled?: boolean;
};

export function EditorTray({
  formId,
  month,
  current,
  pocket,
  onPreview,
  displayPocket,
  only,
  setOnly,
  zero,
  margin = true,
  saving,
  add,
  cancel,
  again,
  disabled,
}: TrayProps) {
  // The pane can remain mounted after Save. Withdraw the projection when
  // its tray leaves, including Back, switching lines or abandoning a draft.
  useEffect(
    () => () => {
      onPreview?.(null);
      last.current = null;
    },
    [onPreview],
  );
  const last = useRef<string | null>(null);
  useEffect(() => {
    const key = JSON.stringify(pocket);
    if (last.current !== key) onPreview?.(pocket);
    last.current = key;
  }, [pocket, onPreview]);
  const name = monthName(parseMonthKey(month)[1], "long");
  return (
    <Tray
      className="max-large:mt-auto"
      primary={
        <Button
          type="submit"
          form={formId}
          loading={saving}
          disabled={disabled}
        >
          {add ? "Ajouter au plan" : "Enregistrer"}
        </Button>
      }
      secondary={
        again ? (
          // Three actions: the primary keeps its row, the two text
          // buttons share the next one (setup step 5).
          <div className="flex basis-full flex-wrap justify-between gap-2">
            <Button variant="text" disabled={saving} onClick={again}>
              Enregistrer et ajouter
            </Button>
            <Button variant="text" disabled={saving} onClick={cancel}>
              Annuler
            </Button>
          </div>
        ) : (
          <Button variant="text" disabled={saving} onClick={cancel}>
            Annuler
          </Button>
        )
      }
    >
      {/* Zero skips the month (plan.md § Fields): no scope to choose, and
          a segment is never disabled (pocket-controls § Segmented buttons). */}
      <Reveal show={Boolean(setOnly) && !zero}>
        <SegmentedButtons
          plain
          className="mb-3"
          label="À partir de quand"
          value={only ? "only" : "from"}
          options={[
            { value: "from", label: `Dès ${name}` },
            { value: "only", label: `${capitalize(name)} seulement` },
          ]}
          // patterns § Saving states: read-only while saving.
          onChange={(v) => {
            if (!saving) setOnly?.(v === "only");
          }}
        />
      </Reveal>
      <Reveal show={Boolean(pocket && margin)}>
        {pocket ? (
          <ResultStrip
            kind="planned"
            className={cx(
              "pt-0 pb-3",
              (!displayPocket || displayPocket === pocket) && "large:sr-only",
            )}
            amount={displayPocket?.margin ?? pocket.margin}
            label={`Marge ${withDe(monthWords(month, current))}`}
          />
        ) : null}
      </Reveal>
    </Tray>
  );
}

// Ask the same pure command as Save for its lines and overrides. Discard the
// writes, including the proposed pot, after computing the two relevant margins.
export function previewCreation(
  state: LocalState | null,
  input: MonthInput | undefined,
  today: IsoDate | undefined,
  id: Id,
  command: Extract<
    CommandInput,
    { type: "instalment.create" | "setAside.create" }
  > | null,
  month: MonthKey,
) {
  if (!state || !input || !today || !command) return null;
  const result = runCommand(state, command, {
    today,
    now: `${today}T12:00:00.000Z`,
    deviceId: id,
    newId: () => id,
  });
  if ("error" in result) return null;
  const lines = new Map(input.lines.map((l) => [l.id, l]));
  const overrides = [...input.overrides];
  for (const w of result.writes) {
    if (w.kind === "line" && w.data) lines.set(w.id, w.data);
    if (w.kind === "lineOverride" && w.data) overrides.push(w.data);
  }
  const draft = { ...input, lines: [...lines.values()], overrides };
  const pocket = planPocket(draft);
  return {
    pocket,
    first:
      month === input.month ? pocket : planPocket(inputOfMonth(draft, month)),
  };
}

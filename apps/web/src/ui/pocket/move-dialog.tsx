"use client";

import {
  type Cents,
  HOME_COPY,
  type HomeMonthKind,
  type Id,
  type MonthKey,
  type MoveSection,
  type MoveSources,
  mayHaveLanded,
  movedMessage,
  moveSheetView,
  newId,
  type PlanMoveResponse,
} from "@pocket/shared";
import { useId, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { FormError, useInvalidSubmit } from "@/ui/plan/form-feedback";
import { useOwnApi } from "@/ui/pocket/own-change";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { MoneyField } from "@/ui/system/money-field";
import { RadioGroup } from "@/ui/system/radio-group";
import { useSnackbar } from "@/ui/system/snackbar";
import { restoreOverrides } from "./undo";

/** A move the page offers: its target, the amount to prefill, its sources. */
export type MoveOffer = {
  target: Id | null;
  /** The month the money moves in: the line's own, else the one shown. */
  month: MonthKey;
  over: Cents;
  sources: MoveSources;
};

/** What _Prendre sur une autre ligne_ opens on. */
export type MoveRequest = {
  /** The over line; null from a negative hero. */
  target: { id: Id; name: string } | null;
  /** The month the money moves in, when it isn't the screen's. */
  month?: MonthKey;
  /** That month's kind, when it isn't the screen's. */
  kind?: HomeMonthKind;
  over: Cents;
  sources: MoveSources;
};

export type MoveLine = { id: Id; name: string; provision?: boolean };

/**
 * The move-money flow on the web (patterns § The move-money flow): a dialog
 * with the amount prefilled, the sources by section with what each does,
 * the largest room preselected and the amount capped at the chosen room.
 * Saving writes the month's overrides, then the snackbar offers _Annuler_,
 * which puts back each touched override exactly (`previous`).
 */
export function useMoveMoney({
  month,
  kind,
  lines,
  onChanged,
  onUnchanged,
}: {
  month: MonthKey;
  kind: HomeMonthKind;
  lines: readonly MoveLine[];
  /**
   * A move or its undo is about to be written (Home's hero then says its
   * new figure). Before the write: the store's new figures may come before
   * the write's promise settles.
   */
  onChanged?: () => void;
  /** It was refused: nothing changed, nothing to say. */
  onUnchanged?: () => void;
}) {
  const api = useOwnApi();
  const snackbar = useSnackbar();
  const [request, setRequest] = useState<MoveRequest | null>(null);

  const undo = (response: PlanMoveResponse) => {
    onChanged?.();
    void restoreOverrides(api, response.previous).catch((error) => {
      onUnchanged?.();
      snackbar.show(apiErrorMessage(error));
    });
  };

  const dialog = (
    <Dialog
      open={request !== null}
      onClose={() => setRequest(null)}
      title={
        request
          ? moveSheetView({
              kind: request.kind ?? kind,
              month: request.month ?? month,
              target: request.target,
              over: request.over,
              sources: request.sources,
              lines: [...lines],
              selected: null,
              amount: request.over,
            }).title
          : HOME_COPY.move
      }
      form
    >
      {request ? (
        <MoveForm
          key={`${request.target?.id ?? "hero"}-${request.over}`}
          request={request}
          month={request.month ?? month}
          kind={request.kind ?? kind}
          lines={lines}
          onCancel={() => setRequest(null)}
          onSending={() => onChanged?.()}
          onRefused={() => onUnchanged?.()}
          onUncertain={(message) => {
            setRequest(null);
            snackbar.show(message);
          }}
          onMoved={(response, amount, from) => {
            setRequest(null);
            snackbar.show(
              movedMessage(amount, from, request.target?.name ?? null),
              { label: HOME_COPY.undo, onAction: () => undo(response) },
            );
          }}
        />
      ) : null}
    </Dialog>
  );

  return { open: setRequest, dialog };
}

function SourceSection({
  section,
  name,
  selected,
  onSelect,
}: {
  section: MoveSection;
  name: string;
  selected: Id | null;
  onSelect: (id: Id) => void;
}) {
  return (
    <div className="flex flex-col">
      <p aria-hidden className="mb-1 text-title-small text-on-surface">
        {section.title}
      </p>
      <RadioGroup
        legend={section.title}
        name={name}
        className="-mx-4 [&>legend]:sr-only"
        value={selected}
        onChange={(id) => onSelect(id as Id)}
        options={section.rows.map((row) => ({
          value: row.lineId,
          label: row.name,
          description: (
            <>
              <span
                aria-hidden
                className="text-amount-small num-pencil text-pencil font-(--pencil-amount-small-font-weight)"
              >
                {row.text}
              </span>
              <span className="sr-only">
                {row.spoken.slice(row.name.length)}
              </span>
            </>
          ),
        }))}
      />
    </div>
  );
}

function MoveForm({
  request,
  month,
  kind,
  lines,
  onCancel,
  onSending,
  onRefused,
  onMoved,
  onUncertain,
}: {
  request: MoveRequest;
  month: MonthKey;
  kind: HomeMonthKind;
  lines: readonly MoveLine[];
  onCancel: () => void;
  /** Right before the write. */
  onSending: () => void;
  /** The write was refused: nothing moved. */
  onRefused: () => void;
  onMoved: (response: PlanMoveResponse, amount: Cents, from: string) => void;
  /** The move may have landed (its leader tab left before answering): close. */
  onUncertain: (message: string) => void;
}) {
  const uid = useId();
  const api = useOwnApi();
  const invalid = useInvalidSubmit();
  const [amount, setAmount] = useState<Cents | null>(request.over);
  const [parseError, setParseError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Id | null>(null);
  const [saving, setSaving] = useState(false);
  // One id per opened dialog: sent again, the store moves nothing more (R2).
  const [moveId] = useState(newId);
  // Read live: two submits in one task both see `saving` false.
  const busy = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  const view = moveSheetView({
    kind,
    month,
    target: request.target,
    over: request.over,
    sources: request.sources,
    lines: [...lines],
    selected,
    amount,
  });

  const save = async () => {
    if (busy.current) return;
    setFormError(null);
    if (view.amount === null) {
      setAmountError(parseError ?? HOME_COPY.amountRequired);
      invalid.report([`${uid}-amount`]);
      return;
    }
    if (view.selected === null) return;
    const from =
      lines.find((l) => l.id === view.selected)?.name ?? view.selected;
    busy.current = true;
    setSaving(true);
    onSending();
    try {
      const response = await api.planMove({
        body: {
          id: moveId,
          month,
          fromLineId: view.selected,
          toLineId: request.target?.id ?? null,
          amount: view.amount,
        },
      });
      onMoved(response, view.amount, from);
    } catch (error) {
      // It may be done: the figures say so, rather than a second try.
      if (mayHaveLanded(error)) onUncertain(apiErrorMessage(error));
      else {
        onRefused();
        setFormError(apiErrorMessage(error));
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4 text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <p className="text-body-medium text-on-surface-variant">
        {view.subtitle}
      </p>
      <FormError message={formError} />
      {invalid.region}
      <MoneyField
        id={`${uid}-amount`}
        label={HOME_COPY.amount}
        value={amount}
        readOnly={saving}
        errorText={amountError}
        supportingText={view.helper ?? undefined}
        onValueChange={(cents, message) => {
          setAmount(cents);
          setParseError(message);
          if (cents !== null) setAmountError(null);
        }}
      />
      {view.spending ? (
        <SourceSection
          section={view.spending}
          name={`${uid}-source`}
          selected={view.selected}
          onSelect={setSelected}
        />
      ) : null}
      {view.savings ? (
        <SourceSection
          section={view.savings}
          name={`${uid}-source`}
          selected={view.selected}
          onSelect={setSelected}
        />
      ) : null}
      {view.note ? (
        <p className="text-body-medium text-on-surface-variant">{view.note}</p>
      ) : null}
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={onCancel}>
          {HOME_COPY.undo}
        </Button>
        {view.button ? (
          <Button type="submit" loading={saving}>
            {view.button}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

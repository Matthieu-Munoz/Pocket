"use client";

import type { Id } from "@pocket/shared";
import { type Ref, useId } from "react";
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { Select } from "@/ui/system/select";
import { CLOSE_TEXT } from "./close-copy";
import type { LeftoverChoiceView, LeftoverOptionValue } from "./close-view";

export type LeftoverSelection = {
  option: LeftoverOptionValue | null;
  potId: Id | null;
};

/**
 * The leftover choice (pocket-components § Leftover choice): a radio group
 * labelled by its title (_Que faire des 126,40 € ?_), one card per option
 * with its consequence; the chosen card fills with `secondaryContainer` and
 * shows the pot select. Nothing is pre-selected. Arrow keys move between the
 * cards (native radios); the pot select follows in tab order. `error`
 * (_Choisis quoi faire du reste_) is announced and set on the group.
 */
export function LeftoverChoice({
  view,
  value,
  onChange,
  error,
  firstRef,
  disabled = false,
}: {
  view: LeftoverChoiceView;
  value: LeftoverSelection;
  onChange: (value: LeftoverSelection) => void;
  error: string | null;
  /** The first card's radio: focus moves there on the error. */
  firstRef?: Ref<HTMLInputElement>;
  disabled?: boolean;
}) {
  const name = useId();
  const titleId = `${name}-title`;
  const errorId = `${name}-error`;
  const chosenPot =
    view.pots.find((p) => p.id === value.potId) ?? view.pots[0] ?? null;
  const potLine = chosenPot ? view.potLine(chosenPot) : null;
  return (
    <div
      role="radiogroup"
      aria-labelledby={titleId}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      className="flex flex-col gap-3"
    >
      <h3 id={titleId} className="text-title-medium text-on-surface">
        <MoneyInText text={view.title} />
      </h3>
      <p
        id={errorId}
        role="alert"
        className="flex min-h-0 items-center gap-1 text-body-small text-error empty:hidden"
      >
        {error ? (
          <>
            <Icon name="error" size={16} />
            {error}
          </>
        ) : null}
      </p>
      {view.options.map((option, index) => {
        const selected = value.option === option.value;
        const optionId = `${name}-${option.value}`;
        return (
          <div
            key={option.value}
            className={cx(
              "flex flex-col gap-3 rounded-large p-4",
              // Dark: secondaryContainer is a near-neutral grey on the navy
              // page; a selection that isn't a row takes primaryContainer
              // (02-color § Dark theme), so the card stays in the palette.
              selected
                ? "bg-secondary-container text-on-secondary-container dark:bg-primary-container dark:text-on-primary-container"
                : "border border-outline-variant bg-object text-on-surface",
            )}
          >
            <label
              htmlFor={optionId}
              className={cx(
                "state-layer -m-2 flex items-start gap-4 rounded-medium p-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary",
                option.disabled ? "cursor-default" : "cursor-pointer",
              )}
            >
              <span className="relative mt-0.5 inline-flex size-5 shrink-0">
                <input
                  ref={index === 0 ? firstRef : undefined}
                  id={optionId}
                  type="radio"
                  name={name}
                  value={option.value}
                  checked={selected}
                  disabled={option.disabled || disabled}
                  onChange={() =>
                    onChange({
                      option: option.value,
                      potId: value.potId ?? view.pots[0]?.id ?? null,
                    })
                  }
                  className="peer absolute inset-0 size-full cursor-[inherit] appearance-none rounded-full border-2 border-on-surface-variant bg-field outline-none transition-colors duration-(--duration-effects-fast) ease-(--easing-effects-fast) checked:border-primary disabled:border-on-surface/38"
                />
                <span
                  aria-hidden
                  className="radio-dot pointer-events-none absolute inset-1.25 rounded-full bg-primary peer-disabled:bg-on-surface/38"
                />
              </span>
              <span
                className={cx(
                  "flex flex-col",
                  option.disabled && "text-on-surface/38",
                )}
              >
                <span className="text-body-large font-medium">
                  {option.label}
                </span>
                <span className="text-body-medium">
                  <MoneyInText text={option.note ?? option.consequence} />
                </span>
              </span>
            </label>
            {option.disabled && option.value === "pot" ? (
              <Button
                flush="start"
                variant="text"
                href="/accounts"
                className="self-start"
              >
                {CLOSE_TEXT.createPot}
              </Button>
            ) : null}
            {selected && option.value === "pot" && view.pots.length > 0 ? (
              <div className="flex flex-col gap-2 ps-9">
                <Select
                  label={CLOSE_TEXT.pot}
                  options={view.pots.map((p) => ({
                    value: p.id,
                    label: p.name,
                  }))}
                  value={chosenPot?.id ?? ""}
                  disabled={disabled}
                  onChange={(event) =>
                    onChange({
                      option: "pot",
                      potId: event.target.value as Id,
                    })
                  }
                />
                {potLine ? (
                  <p className="flex items-start gap-1 text-body-medium">
                    {view.amount < 0 ? (
                      <Icon name="info" size={18} className="mt-0.5" />
                    ) : null}
                    <span>
                      <MoneyInText text={potLine} />
                    </span>
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

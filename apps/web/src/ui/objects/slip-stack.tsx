"use client";

import {
  moreSlips,
  type SlipChoice,
  type SlipView,
  stackSlips,
  toDoLabel,
} from "@pocket/shared";
import {
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import { Button } from "@/ui/system/button";
import { clockValue } from "@/ui/system/motion-clock";
import { webSpring } from "@/ui/system/web-motion";
import { orderSlips, slipAfter, stillDone } from "./slip-logic";

/**
 * What a slip's button does. A promise: the slip waits for it, `true` puts
 * it away, `false` leaves it (its sheet was closed), an error leaves it with
 * the error. Nothing: it opened a screen, and the slip stays.
 */
export type SlipAct<T extends SlipView> = (
  slip: T,
) => Promise<boolean> | undefined;

/** One action at a time: a second tap while it saves does nothing. */
function useSlipAct<T extends SlipView>(onAct: SlipAct<T>) {
  const running = useRef<string | null>(null);
  const mounted = useRef(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const act = async (slip: T, putAway: () => Promise<void> | void) => {
    if (running.current !== null) return;
    running.current = slip.id;
    try {
      const answer = onAct(slip);
      if (!answer) return;
      setError(null);
      setBusy(slip.id);
      if ((await answer) && mounted.current) await putAway();
    } catch (cause) {
      setError({ id: slip.id, text: apiErrorMessage(cause) });
    } finally {
      running.current = null;
      setBusy(null);
    }
  };
  return { act, busy, error };
}

/**
 * The slips saved here that their list still has as they were: they are never
 * drawn, nor pressed, a second time. Gone from the list, or read again, one is
 * forgotten: an _Annuler_ may bring it back, and `short` or `unsent` may still
 * be true (`stillDone`).
 */
function useDone<T extends SlipView>(slips: readonly T[]) {
  const [done, setDone] = useState<readonly T[]>([]);
  const kept = stillDone(done, slips);
  if (kept.length < done.length) setDone(kept);
  return [kept, (slip: T) => setDone((all) => [...all, slip])] as const;
}

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * What waits, in the pocket's mouth (pocket-objects § Slip): the front
 * slip with its one button, up to two behind it by name, then a count. It
 * takes any list of slips, in order, and reads no slip's kind. Done and
 * saved, the front one goes down behind the pocket and the next is there
 * (`home.slips.put-away`); one behind comes to the front when pressed
 * (`home.slips.bring-forward`), until the screen is opened again.
 */
export function SlipStack<T extends SlipView>({
  slips,
  onAct,
  asks,
  tall,
  onMore,
  onAll,
  focusNext,
}: {
  slips: readonly T[];
  onAct: SlipAct<T>;
  /** Its action opens a sheet first: no progress on the button meanwhile. */
  asks?: (slip: T) => boolean;
  /** Its detail is a sentence (a tip): room for two lines. */
  tall?: (slip: T) => boolean;
  /** The front slip's text: its detail, where it has one. */
  onMore?: (slip: T) => void;
  /** _et 2 autres_: the list, _À faire_. */
  onAll: () => void;
  /** Where focus goes when the last slip is put away: the figure. */
  focusNext?: RefObject<HTMLElement | null>;
}) {
  const titleId = useId();
  const root = useRef<HTMLDivElement>(null);
  const [first, setFirst] = useState<string | null>(null);
  const [done, setDone] = useDone(slips);
  // While one is being done the stack holds still, whatever the list says.
  const [held, setHeld] = useState<T[] | null>(null);
  const { act, busy, error } = useSlipAct(onAct);

  const list = held ?? orderSlips(slips, first, done);
  const { front, behind, rest } = stackSlips(list);

  // What the next front slip does once it is drawn: rise from `from` px, and
  // take the focus.
  const next = useRef<{ from: number } | null>(null);
  // The way down of the one put away: over once the next front one is drawn,
  // which may be the same slip, still to do.
  const went = useRef<Animation | null>(null);
  const frontId = front?.id ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new front slip
  useLayoutEffect(() => {
    const move = next.current;
    if (!move || held) return;
    next.current = null;
    went.current?.cancel();
    went.current = null;
    const slip = root.current?.querySelector<HTMLElement>("[data-slip-front]");
    const target =
      slip?.querySelector<HTMLElement>("[data-slip-do]") ?? focusNext?.current;
    target?.focus({ preventScroll: true });
    if (slip && !still())
      slip.animate(
        [{ translate: `0 ${move.from}px` }, { translate: "0 0" }],
        webSpring("spatial-fast"),
      );
  }, [frontId, held, focusNext]);

  const putAway = async (slip: T) => {
    const node = root.current?.querySelector<HTMLElement>("[data-slip-front]");
    if (node && !still()) {
      const down = node.animate(
        [{ translate: "0 0" }, { translate: `0 ${node.offsetHeight}px` }],
        {
          ...webSpring("standard-spatial-default"),
          // Under a sheet: once it has left.
          delay: asks?.(slip) ? clockValue("--duration-exit") : 0,
          fill: "forwards",
        },
      );
      went.current = down;
      await down.finished.catch(() => {});
    }
    next.current = { from: -6 };
    setDone(slip);
    setHeld(null);
  };
  const press = async (slip: T) => {
    if (busy !== null) return;
    setHeld(list);
    await act(slip, () => putAway(slip));
    setHeld(null);
  };

  if (!front) return null;
  const failed = error?.id === front.id ? error.text : null;
  const words = (
    <>
      <span className="block text-[1rem]/[1.3125rem] font-semibold">
        {front.title}
      </span>
      {failed ? null : (
        <span className="block text-[0.875rem]/[1.1875rem] text-pencil">
          {front.detail}
        </span>
      )}
    </>
  );
  return (
    <div ref={root}>
      <h2 id={titleId} className="sr-only">
        {toDoLabel(list.length)}
      </h2>
      {/* The front slip is read first, and drawn last. */}
      {/* biome-ignore lint/a11y/useSemanticElements: not a group of fields */}
      <div
        role="group"
        aria-labelledby={titleId}
        className="flex flex-col-reverse px-2"
      >
        <div
          key={front.id}
          data-slip-front=""
          data-tip={tall?.(front) || undefined}
          className="obj-slip flex flex-col justify-center gap-x-3 gap-y-2 @min-[17rem]/pocket:flex-row @min-[17rem]/pocket:items-center"
        >
          <div className="min-w-0 flex-1 wrap-anywhere">
            {front.more && onMore ? (
              <button
                type="button"
                aria-haspopup="dialog"
                className="state-layer -ms-2 block w-[calc(100%+0.5rem)] rounded-small py-0.5 ps-2 text-start before:bg-on-surface"
                onClick={() => onMore(front)}
              >
                {words}
              </button>
            ) : (
              words
            )}
            {failed ? (
              <p role="alert" className="text-[0.875rem]/[1.1875rem]">
                {failed}
              </p>
            ) : null}
          </div>
          <Button
            size="object"
            variant="tonal"
            data-slip-do=""
            aria-label={front.spoken}
            className="self-start @min-[17rem]/pocket:self-center"
            loading={busy === front.id && !asks?.(front)}
            onClick={() => void press(front)}
          >
            {front.button}
          </Button>
        </div>
        {behind.map((slip) => (
          <button
            key={slip.id}
            type="button"
            className="obj-slip-behind state-layer focus-inset text-start text-[0.875rem]/[1.25rem] font-medium"
            onClick={() => {
              if (busy !== null) return;
              next.current = { from: -18 };
              setFirst(slip.id);
            }}
          >
            {slip.title}
          </button>
        ))}
        {rest > 0 ? (
          <button
            type="button"
            aria-haspopup="dialog"
            className="obj-slip-behind state-layer focus-inset text-start text-[0.875rem]/[1.25rem] font-medium"
            onClick={onAll}
          >
            {moreSlips(rest)}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The inside of _À faire_: every slip in its order, each with its button.
 * Saved, a slip leaves at once, and the focus goes to the next one's button.
 * None left: the sheet is the screen's to close.
 */
export function SlipList<T extends SlipView>({
  slips,
  onAct,
  asks,
}: {
  slips: readonly T[];
  onAct: SlipAct<T>;
  asks?: (slip: T) => boolean;
}) {
  const root = useRef<HTMLUListElement>(null);
  const { act, busy, error } = useSlipAct(onAct);
  const [done, setDone] = useDone(slips);
  const list = orderSlips(slips, null, done);
  const ids = list.map((slip) => slip.id);

  // The slip just saved and the list it was in, until it is drawn without it.
  const left = useRef<{ id: string; order: string[] } | null>(null);
  useLayoutEffect(() => {
    const from = left.current;
    if (!from || ids.includes(from.id)) {
      // Still to do: its own button is there again, and kept the focus.
      if (
        from &&
        slips.some((slip) => slip.id === from.id && !done.includes(slip))
      )
        left.current = null;
      return;
    }
    left.current = null;
    // Already on another slip: it stays there.
    if (root.current?.contains(document.activeElement)) return;
    const next = slipAfter(from.order, from.id, ids);
    if (next === null) return;
    root.current
      ?.querySelector<HTMLElement>(`[data-slip="${CSS.escape(next)}"] button`)
      ?.focus();
  });
  const press = (slip: T) =>
    act(slip, () => {
      left.current = { id: slip.id, order: ids };
      setDone(slip);
    });

  return (
    <ul ref={root} className="divide-y divide-outline-variant text-on-surface">
      {list.map((slip) => (
        <li
          key={slip.id}
          data-slip={slip.id}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3"
        >
          <div className="min-w-0 flex-1 basis-40 wrap-anywhere">
            <p className="text-[1rem]/[1.3125rem] font-semibold">
              {slip.title}
            </p>
            {error?.id === slip.id ? (
              <p role="alert">{error.text}</p>
            ) : (
              <p className="text-[0.875rem]/[1.1875rem] text-pencil">
                {slip.detail}
              </p>
            )}
          </div>
          <Button
            size="object"
            variant="tonal"
            aria-label={slip.spoken}
            loading={busy === slip.id && !asks?.(slip)}
            onClick={() => void press(slip)}
          >
            {slip.button}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** The inside of a slip's own sheet: what it is about, and its second choices. */
export function SlipDetail<T extends SlipView>({
  slip,
  onChoose,
}: {
  slip: T;
  onChoose: (choice: SlipChoice) => void;
}) {
  const { text = null, choices = [] } = slip.more ?? {};
  return (
    <div className="flex flex-col gap-3 text-[1rem]/[1.5rem] text-on-surface">
      <p className="first-letter:uppercase">{slip.detail}</p>
      {text ? <p className="text-pencil">{text}</p> : null}
      {choices.length > 0 ? (
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {choices.map((choice) => (
            <Button
              key={choice.kind}
              size="object"
              variant="text"
              onClick={() => onChoose(choice)}
            >
              {choice.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

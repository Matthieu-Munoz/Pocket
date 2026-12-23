"use client";

import {
  moreSlips,
  type SlipChoice,
  type SlipView,
  stackSlips,
  toDoLabel,
} from "@pocket/shared";
import Link from "next/link";
import {
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import { MoneyInText } from "@/ui/pocket/money-text";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { Button } from "@/ui/system/button";
import { glideHeight } from "@/ui/system/glide-height";
import { clockValue } from "@/ui/system/motion-clock";
import { Reveal } from "@/ui/system/reveal";
import { RowFades } from "@/ui/system/row-fades";
import { reducedMotion, webSpring } from "@/ui/system/web-motion";
import { SheetError } from "./sheet-error";
import { orderSlips, slipAfter, slipPassage, stillDone } from "./slip-logic";

/**
 * What a slip's button does. A promise: the slip waits for it, `true` puts
 * it away, `false` leaves it (its sheet was closed), an error leaves it with
 * the error. Nothing: it opened a screen, and the slip stays.
 */
export type SlipAct<T extends SlipView> = (
  slip: T,
) => Promise<boolean> | undefined;

/** A detail may handle its own save and retry, and report how it closed. */
type SlipMore<T> =
  | ((slip: T) => void)
  | ((slip: T) => Promise<"done" | "ignore" | undefined>);

type SlipOptions<T> = {
  onMore?: SlipMore<T>;
  /** A title which navigates rather than opening a detail sheet. */
  href?: (slip: T) => string | undefined;
  retry?: string;
};

/** One action at a time: a second tap while it saves does nothing. */
function useSlipAct<T extends SlipView>(onAct: SlipAct<T>) {
  const running = useRef<string | null>(null);
  const mounted = useRef(true);
  const [busy, setBusy] = useState<{ id: string; review: boolean } | null>(
    null,
  );
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const act = async (
    slip: T,
    putAway: (ignore: boolean) => Promise<void> | void,
    review?: SlipMore<T>,
  ) => {
    if (running.current !== null) return;
    running.current = slip.id;
    try {
      const answer = review ? review(slip) : onAct(slip);
      if (!answer) return;
      setError(null);
      setBusy({ id: slip.id, review: !!review });
      const saved = await answer;
      if (saved && mounted.current) await putAway(saved === "ignore");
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

/**
 * The pocket under the slips glides with what they take (M4): when one is
 * put away, the last one too, and when the person's own change brings one
 * back. `moved` says so once; a sync's change settles at once. From the
 * height as last painted, so a second change takes over midway.
 */
function useSlipRoom(slips: string) {
  const root = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const painted = useRef(0);
  const glide = useRef<Animation | undefined>(undefined);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    painted.current = el.offsetHeight;
    // After each layout, a glide's own frames included.
    const observer = new ResizeObserver(() => {
      painted.current = el.offsetHeight;
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      glide.current?.cancel();
    };
  }, []);
  const last = useRef(slips);
  // Back on screen: what changed meanwhile has its room already.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only as it shows
  useLayoutEffect(() => {
    last.current = slips;
  }, []);
  useLayoutEffect(() => {
    if (last.current === slips) return;
    last.current = slips;
    const own = moved.current || ownChangeNow();
    moved.current = false;
    glide.current?.cancel();
    glide.current =
      own && root.current
        ? glideHeight(root.current, painted.current)
        : undefined;
  }, [slips]);
  return { root, moved };
}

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
  href,
  retry,
  onAll,
  focusNext,
}: SlipOptions<T> & {
  slips: readonly T[];
  onAct: SlipAct<T>;
  /** Its action opens a sheet first: no progress on the button meanwhile. */
  asks?: (slip: T) => boolean;
  /** Its detail is a sentence (a tip): room for two lines. */
  tall?: (slip: T) => boolean;
  /** _et 2 autres_: the list, _À faire_. */
  onAll: () => void;
  /** Where focus goes when the last slip is put away: the figure. */
  focusNext?: RefObject<HTMLElement | null>;
}) {
  const titleId = useId();
  const [first, setFirst] = useState<string | null>(null);
  const [done, setDone] = useDone(slips);
  // While one is being done the stack holds still, whatever the list says.
  const [held, setHeld] = useState<T[] | null>(null);
  const { act, busy, error } = useSlipAct(onAct);

  const list = held ?? orderSlips(slips, first, done);
  const { front, behind, rest } = stackSlips(list);
  const { root, moved } = useSlipRoom(list.map((slip) => slip.id).join(" "));

  // What the next front slip does once it is drawn: rise from `from` px, and
  // take the focus.
  const next = useRef<{ from: number } | null>(null);
  // The way down of the one put away: over once the next front one is drawn,
  // which may be the same slip, still to do.
  const went = useRef<Animation | null>(null);
  const passage = useRef<ReturnType<typeof slipPassage> | null>(null);
  useLayoutEffect(() => {
    passage.current?.observe(slips, () => {
      went.current?.cancel();
      next.current = { from: 0 };
    });
  }, [slips]);
  useLayoutEffect(
    () => () => {
      passage.current = null;
      went.current?.cancel();
    },
    [],
  );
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
    if (slip && move.from && !reducedMotion())
      slip.animate(
        [{ translate: `0 ${move.from}px` }, { translate: "0 0" }],
        webSpring("spatial-fast"),
      );
  });

  const putAway = async (slip: T, ignore: boolean) => {
    const active = passage.current;
    if (!active || active.restored) return;
    const node = root.current?.querySelector<HTMLElement>("[data-slip-front]");
    if (node && (ignore || !reducedMotion())) {
      const down = node.animate(
        ignore
          ? [{ opacity: 1 }, { opacity: 0 }]
          : [{ translate: "0 0" }, { translate: `0 ${node.offsetHeight}px` }],
        {
          ...webSpring(ignore ? "effects-default" : "standard-spatial-default"),
          // Under a sheet: once it has left.
          delay: asks?.(slip) ? clockValue("--duration-exit") : 0,
          fill: "forwards",
        },
      );
      node.inert = true;
      went.current = down;
      const preference = matchMedia("(prefers-reduced-motion: reduce)");
      const stop = () => down.finish();
      preference.addEventListener("change", stop);
      await down.finished.catch(() => {});
      preference.removeEventListener("change", stop);
      node.inert = false;
    }
    if (active !== passage.current || active.restored) return;
    next.current = { from: ignore ? 0 : -6 };
    moved.current = true;
    setDone(slip);
    setHeld(null);
  };
  const press = async (slip: T, review?: SlipMore<T>) => {
    if (busy !== null || passage.current) return;
    passage.current = slipPassage(slip.id);
    setHeld(list);
    await act(slip, (ignore) => putAway(slip, ignore), review);
    passage.current = null;
    setHeld(null);
  };

  // Kept with none left, so the pocket glides up to where they were. Taller
  // than what it holds, it holds it against the pocket.
  const room = "flex flex-col [justify-content:safe_flex-end]";
  if (!front) return <div ref={root} className={room} />;
  const failed = error?.id === front.id ? error.text : null;
  const link = href?.(front);
  const titleClass =
    "state-layer -ms-2 block w-[calc(100%+0.5rem)] rounded-small py-0.5 ps-2 text-start before:bg-on-surface";
  const words = (
    <>
      <span className="block text-object-name/5.25 font-semibold">
        {front.title}
      </span>
      {failed ? null : (
        <span className="block text-object-detail text-pencil">
          <MoneyInText text={front.detail} />
        </span>
      )}
    </>
  );
  return (
    <div ref={root} className={room}>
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
          className="obj-slip flex flex-col justify-center gap-x-3 gap-y-2 @min-object-md/pocket:flex-row @min-object-md/pocket:items-center"
        >
          <div className="min-w-0 flex-1 wrap-anywhere">
            {link ? (
              <Link href={link} className={titleClass}>
                {words}
              </Link>
            ) : front.more && onMore ? (
              <button
                type="button"
                aria-haspopup="dialog"
                className={titleClass}
                onClick={() => void press(front, onMore)}
              >
                {words}
              </button>
            ) : (
              words
            )}
            <Reveal show={failed !== null}>
              <SheetError message={failed ?? ""} />
            </Reveal>
          </div>
          <Button
            size="object"
            variant="tonal"
            data-slip-do=""
            aria-label={
              failed && retry ? `${retry}. ${front.spoken}` : front.spoken
            }
            className="self-start @min-object-md/pocket:self-center"
            loading={busy?.id === front.id && !busy.review && !asks?.(front)}
            onClick={() => void press(front)}
          >
            {failed && retry ? retry : front.button}
          </Button>
        </div>
        {behind.map((slip) => (
          <button
            key={slip.id}
            type="button"
            className="obj-slip-behind state-layer focus-inset text-start text-object-detail/5 font-medium"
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
            className="obj-slip-behind state-layer focus-inset text-start text-object-detail/5 font-medium"
            onClick={() => {
              if (!busy) onAll();
            }}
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
 * Saved, a slip leaves, and the focus goes at once to the next one's button.
 * None left: the sheet is the screen's to close.
 */
export function SlipList<T extends SlipView>({
  slips,
  onAct,
  asks,
  onMore,
  href,
  retry,
}: SlipOptions<T> & {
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
      ?.querySelector<HTMLElement>(
        `[data-slip="${CSS.escape(next)}"] [data-slip-do]`,
      )
      ?.focus();
  });
  const press = (slip: T, review?: SlipMore<T>) =>
    act(
      slip,
      () => {
        left.current = { id: slip.id, order: ids };
        setDone(slip);
      },
      review,
    );

  return (
    <RowFades scope="" rows="li" own>
      <ul
        ref={root}
        className="divide-y divide-outline-variant text-on-surface"
      >
        {list.map((slip) => {
          const link = href?.(slip);
          const failed = error?.id === slip.id;
          const titleClass = "text-object-name/5.25 font-semibold";
          const title = (
            <>
              {slip.title}
              {slip.detail ? (
                <span className="sr-only">{slip.detail}</span>
              ) : null}
            </>
          );
          return (
            <li
              key={slip.id}
              data-slip={slip.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3"
            >
              <div className="min-w-0 flex-1 basis-40 wrap-anywhere">
                {link ? (
                  <Link
                    className={`state-layer inline-flex min-h-11 items-center ${titleClass}`}
                    href={link}
                  >
                    {title}
                  </Link>
                ) : slip.more && onMore ? (
                  <button
                    type="button"
                    className={`state-layer min-h-11 text-start ${titleClass}`}
                    aria-haspopup="dialog"
                    onClick={() => void press(slip, onMore)}
                  >
                    {title}
                  </button>
                ) : (
                  <p className={titleClass}>{slip.title}</p>
                )}
                {failed ? (
                  <p role="alert">{error.text}</p>
                ) : (
                  <p
                    aria-hidden={
                      link || (slip.more && onMore) ? true : undefined
                    }
                    className="text-object-detail text-pencil"
                  >
                    <MoneyInText text={slip.detail} />
                  </p>
                )}
              </div>
              <Button
                size="object"
                variant="tonal"
                data-slip-do=""
                aria-label={
                  failed && retry ? `${retry}. ${slip.spoken}` : slip.spoken
                }
                loading={busy?.id === slip.id && !busy.review && !asks?.(slip)}
                onClick={() => void press(slip)}
              >
                {failed && retry ? retry : slip.button}
              </Button>
            </li>
          );
        })}
      </ul>
    </RowFades>
  );
}

/** The inside of a slip's own sheet: what it is about, and its second choices. */
export function SlipDetail<T extends SlipView>({
  slip,
  choices = slip.more?.choices ?? [],
  onChoose,
}: {
  slip: T;
  /** Its own by default; Home's come from `slipChoices`. */
  choices?: readonly SlipChoice[];
  onChoose: (choice: SlipChoice) => void;
}) {
  const { text = null } = slip.more ?? {};
  return (
    <div className="flex flex-col gap-3 text-body-large text-on-surface">
      <p className="first-letter:uppercase">
        <MoneyInText text={slip.detail} />
      </p>
      {text ? (
        <p className="text-pencil">
          <MoneyInText text={text} />
        </p>
      ) : null}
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

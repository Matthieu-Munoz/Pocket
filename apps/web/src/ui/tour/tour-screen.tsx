"use client";

import {
  TOUR_COPY as C,
  DISCOVER_COPY,
  TOUR_END,
  TOUR_LINES,
  TOUR_START,
  type TourLineKey,
  type TourState,
  tourBars,
  tourLabel,
  tourMade,
  tourReducer,
  tourRest,
  tourRestWhile,
  tourText,
} from "@pocket/shared";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { groupVars, iconOf, levelFill } from "@/ui/objects/look";
import { AddButton } from "@/ui/system/add-button";
import { BarFill } from "@/ui/system/bar-fill";
import { Button } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { clockValue } from "@/ui/system/motion-clock";
import { reducedMotion, webSpring } from "@/ui/system/web-motion";
import { NoteSheet } from "./note-sheet";
import { PaySlip } from "./pay-slip";
import { PlanLines, type Stroke } from "./plan-lines";
import { TestSheet } from "./test-sheet";
import { ADD_PLACE, QUIET_BUTTON, WIDE_BUTTON } from "./tour-button";
import { TourFigure } from "./tour-figure";
import { tourFoot } from "./tour-logic";
import { TourGoal, TourMonths } from "./tour-months";
import "./tour.css";

/** Before a line leaves upwards (`setup.tour.go-to-another-gesture`). */
const LEAVES = "translateY(-0.375rem)";

/**
 * The first-run tour (onboarding design § The tour), as locked: five
 * gestures on an example month, then _À toi_. All of it lives here: nothing
 * is written, sent, or kept when it is left halfway.
 */
export function TourScreen({
  start = TOUR_START,
  replay,
  onSkip,
  onEnd,
  onPrepare,
  onLater,
  onLeave,
}: {
  start?: TourState;
  /** Played again from _Découvrir Pocket_: it ends on one button. */
  replay: boolean;
  /** _Passer_, at any gesture. */
  onSkip: (tour: TourState) => void;
  /** _À toi_ was reached. */
  onEnd: () => void;
  onPrepare: () => void;
  onLater: () => void;
  /** A replay's _Terminer_, and back on its first gesture. */
  onLeave: () => void;
}) {
  const [tour, act] = useReducer(tourReducer, start);
  const [stroke, setStroke] = useState<Stroke | null>(null);
  // The last colour is still going in: the sentence waits for it.
  const [settling, setSettling] = useState(false);
  const [sheet, setSheet] = useState<"note" | "test" | null>(null);
  // Where the focus goes once the gesture is made, or left.
  const [focus, setFocus] = useState<{ on: "title" | "foot" } | null>(null);
  const [said, setSaid] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const leaving = useRef<Animation[] | null>(null);

  const { gesture } = tour;
  const ended = gesture === TOUR_END;
  const made = tourMade(tour) && !settling;
  // Until the marker is there, the gesture still asks what it asked.
  const shown: TourState = settling
    ? { ...tour, planned: tour.planned.slice(0, -1) }
    : tour;
  const text = tourText(shown, { replay });
  const rest = tourRest(tour);

  useEffect(() => {
    if (!settling) return;
    const timer = setTimeout(
      () => setSettling(false),
      reducedMotion() ? 0 : clockValue("--budget-plan"),
    );
    return () => clearTimeout(timer);
  }, [settling]);

  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (ended) end.current();
  }, [ended]);

  // What the gesture did, said once. A new gesture's sentence takes the
  // focus instead, which says it.
  const sentence = [text.title, text.detail].filter(Boolean).join(" ");
  const before = useRef(sentence);
  useEffect(() => {
    if (before.current === sentence) return;
    before.current = sentence;
    setSaid(made ? sentence : "");
  }, [sentence, made]);

  // The sentence fades in; the pocket under it never moves.
  const drawn = useRef(sentence);
  const say = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (drawn.current === sentence) return;
    drawn.current = sentence;
    if (reducedMotion()) return;
    say.current?.animate([{ opacity: 0 }, {}], webSpring("effects-default"));
  }, [sentence]);

  useEffect(() => {
    if (!focus) return;
    if (focus.on === "title") title.current?.focus({ preventScroll: true });
    else if (made)
      foot.current?.querySelector("button")?.focus({ preventScroll: true });
    else return;
    setFocus(null);
  }, [focus, made]);

  const next = () => {
    act({ type: "next" });
    setFocus({ on: "title" });
  };
  const onNext = () => {
    // Pressed again while they leave: at once.
    if (leaving.current) {
      for (const line of leaving.current) line.finish();
      return;
    }
    const gone =
      gesture === 1 && !reducedMotion()
        ? (bars.current?.querySelectorAll(
            "[data-line=loyer], [data-line=voyage]",
          ) ?? [])
        : [];
    if (gone.length === 0) return next();
    const plays = Array.from(gone, (line) =>
      line.animate([{}, { opacity: 0, transform: LEAVES }], {
        ...webSpring("exit"),
        fill: "forwards",
      }),
    );
    leaving.current = plays;
    Promise.all(plays.map((play) => play.finished)).then(
      () => {
        leaving.current = null;
        next();
      },
      // Cancelled by the way back.
      () => {},
    );
  };
  const onBack = () => {
    for (const line of leaving.current ?? []) line.cancel();
    leaving.current = null;
    setStroke(null);
    setSettling(false);
    if (gesture === 0) return onLeave();
    act({ type: "back" });
    setFocus({ on: "title" });
  };

  const onPlan = (line: TourLineKey, keys: boolean) => {
    act({ type: "plan", line });
    if (tour.planned.length === TOUR_LINES.length - 1) {
      setSettling(true);
      if (keys) setFocus({ on: "foot" });
      return;
    }
    const planned = tourReducer(tour, { type: "plan", line });
    const now = TOUR_LINES.find((l) => l.key === line);
    if (now) setSaid(C.plannedSaid(now, tourRest(planned)));
  };

  const canGoBack = gesture > 0 || replay;
  const holds = tourFoot(tour, settling);
  /** Add's own arrow up: a tap shows what a hold shows. */
  const showTest = () =>
    foot.current
      ?.querySelector("[data-add-button]")
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
      );

  return (
    <div className="tour">
      <main id="contenu" className="tour-column" data-gesture={gesture}>
        <div className="tour-top">
          {canGoBack ? (
            <span className="grid size-touch-target shrink-0 place-items-center">
              <IconButton
                icon="arrow_back"
                label={gesture === 0 ? DISCOVER_COPY.back : C.back}
                onClick={onBack}
              />
            </span>
          ) : (
            <span className="size-touch-target shrink-0" />
          )}
          {ended ? null : (
            <>
              <div
                role="img"
                aria-label={C.progress(gesture)}
                className="tour-steps"
              >
                {[0, 1, 2, 3, 4].map((i) => (
                  <i
                    key={i}
                    data-is={
                      i < gesture ? "made" : i === gesture ? "now" : undefined
                    }
                  />
                ))}
              </div>
              <Button
                variant="text"
                className="px-2.5! text-object-label! font-[550]!"
                onClick={() => onSkip(tour)}
              >
                {C.skip}
              </Button>
            </>
          )}
        </div>
        <div ref={say} className="tour-say">
          <h1
            ref={title}
            tabIndex={-1}
            className="tour-title"
            aria-describedby={text.detail ? "tour-detail" : undefined}
          >
            {text.title}
          </h1>
          {text.detail ? (
            <p id="tour-detail" className="tour-detail">
              {text.detail}
            </p>
          ) : null}
        </div>
        <p aria-live="polite" className="sr-only">
          {said}
        </p>
        <div className="tour-stage">
          <div className="obj-pocket">
            <div
              className="tour-mouth"
              data-shut={(gesture === 0 ? tour.paid : !ended) || undefined}
            >
              {gesture === 0 && !tour.paid ? (
                <PaySlip
                  onPaid={(keys) => {
                    act({ type: "pay" });
                    if (keys) setFocus({ on: "foot" });
                  }}
                />
              ) : null}
            </div>
            <div className="obj-front">
              <p className="tour-label">
                <span>{tourLabel(shown)}</span>
                {ended ? null : <small>{C.example}</small>}
              </p>
              {gesture === 4 ? (
                <TourMonths
                  month={tour.month}
                  onMonth={(index) => act({ type: "month", index })}
                />
              ) : (
                <TourFigure
                  value={
                    ended
                      ? 0
                      : stroke
                        ? tourRestWhile(tour, stroke.line, stroke.ratio)
                        : rest
                  }
                  look={
                    ended || !tour.paid ? "dry" : rest < 0 ? "short" : "swipe"
                  }
                  held={stroke !== null}
                  scope={gesture}
                  drying={ended}
                />
              )}
            </div>
          </div>
          <div ref={bars}>
            {gesture === 1 ? (
              <PlanLines
                planned={tour.planned}
                onStroke={setStroke}
                onPlan={onPlan}
              />
            ) : null}
            {gesture === 2 || gesture === 3 ? (
              <SpendingLines tour={tour} />
            ) : null}
            {gesture === 4 ? <TourGoal month={tour.month} /> : null}
          </div>
        </div>
        <div ref={foot} className="tour-foot">
          {holds === "continue" ? (
            <Button className={WIDE_BUTTON} onClick={onNext}>
              {C.continue}
            </Button>
          ) : null}
          {holds === "add" ? (
            <AddButton
              placement="fab"
              tooltip="aboveEnd"
              className={ADD_PLACE}
              onClick={() => setSheet("note")}
            />
          ) : null}
          {holds === "test" ? (
            <AddButton
              placement="fab"
              className={ADD_PLACE}
              onClick={showTest}
              offers={[
                {
                  id: "test",
                  label: C.test,
                  icon: "shopping_bag",
                  onChoose: () => setSheet("test"),
                },
              ]}
            />
          ) : null}
          {holds === "end" ? (
            <End
              replay={replay}
              onPrepare={onPrepare}
              onLater={onLater}
              onLeave={onLeave}
            />
          ) : null}
        </div>
      </main>
      <NoteSheet
        open={sheet === "note"}
        onClose={() => setSheet(null)}
        onNote={(line, amount) => {
          setSheet(null);
          act({ type: "spend", line, amount });
          setFocus({ on: "foot" });
        }}
      />
      <TestSheet
        open={sheet === "test"}
        tour={tour}
        onClose={() => setSheet(null)}
        onTested={() => {
          setSheet(null);
          act({ type: "test" });
          setFocus({ on: "foot" });
        }}
      />
    </div>
  );
}

/** Gestures 3 and 4: the two lines an expense can go to, as Home's bars. */
function SpendingLines({ tour }: { tour: TourState }) {
  return (
    <div className="tour-below">
      {tourBars(tour).map((bar) => (
        <div
          key={bar.key}
          data-line={bar.key}
          data-track={!bar.over || undefined}
          data-outline={bar.over || undefined}
          className="obj-bar tour-line"
          style={groupVars(bar.color)}
        >
          <BarFill
            scope={String(bar.level)}
            data-off={!bar.over || undefined}
            className="obj-hatch"
          />
          <BarFill
            scope={String(bar.level)}
            {...levelFill(bar.level)}
            className="obj-level"
          />
          <Icon name={iconOf(bar.icon)} className="[--icon-size:1.375rem]!" />
          <span className="tour-line-name">{bar.name}</span>
          {/* What the expense did is said where it was made. */}
          {bar.end && tour.gesture === 2 ? (
            <span className="tour-line-end">{bar.end}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function End({
  replay,
  onPrepare,
  onLater,
  onLeave,
}: {
  replay: boolean;
  onPrepare: () => void;
  onLater: () => void;
  onLeave: () => void;
}): ReactNode {
  if (replay)
    return (
      <Button className={WIDE_BUTTON} onClick={onLeave}>
        {C.finish}
      </Button>
    );
  return (
    <>
      <Button variant="text" className={QUIET_BUTTON} onClick={onLater}>
        {C.later}
      </Button>
      <Button className={WIDE_BUTTON} onClick={onPrepare}>
        {C.prepare}
      </Button>
    </>
  );
}

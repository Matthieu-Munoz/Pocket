"use client";

import type { ComptesView } from "@pocket/shared";
import Link from "next/link";
import {
  type CSSProperties,
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import styles from "./account-day-reader.module.css";
import {
  type DayLine,
  type DayPointer,
  dayDrawing,
  dayKey,
  dayPointer,
  resetDay,
} from "./account-day-reader-logic";
import { accountHref } from "./accounts-view";

type Lead = NonNullable<ComptesView["everyday"]["lead"]>;
type Props = {
  lead: Lead;
  chosen?: boolean;
  line: DayLine;
  focusNext: RefObject<HTMLAnchorElement | null>;
};

export function AccountDayReader(props: Props) {
  // A new day or a second reading arriving today can change what an
  // index means. An amount correction alone leaves the chosen day in place.
  const { points, todayIndex } = props.line;
  const range = [
    props.lead.id,
    points[0]?.day,
    points.at(-1)?.day,
    todayIndex,
    points.length,
  ].join("/");
  return <Reader key={range} {...props} />;
}

function Reader({ lead, line, focusNext, chosen }: Props) {
  const gradient = useId();
  const diagram = useMemo(() => dayDrawing(line), [line]);
  const input = useRef<HTMLInputElement>(null);
  const pointer = useRef<number | null>(null);
  const state = useRef(resetDay);
  const [index, setIndex] = useState<number | null>(null);
  const reading = index === null ? null : line.readings[index];
  const current = index ?? line.todayIndex;
  const today = diagram.points[line.todayIndex];
  const selected = index === null ? null : diagram.points[index];

  const choose = useCallback((index: number | null) => {
    pointer.current = null;
    state.current = { index, gesture: null };
    setIndex(index);
  }, []);
  const reset = useCallback(() => choose(null), [choose]);
  const active = index !== null;
  useEffect(() => {
    if (!active) return;
    const outside = (event: globalThis.PointerEvent) => {
      if (!input.current?.parentElement?.contains(event.target as Node))
        reset();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") reset();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", onEscape);
    window.addEventListener("blur", reset);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", onEscape);
      window.removeEventListener("blur", reset);
    };
  }, [active, reset]);

  const read = (event: PointerEvent<HTMLDivElement>, kind: DayPointer) => {
    const next = dayPointer(
      state.current,
      diagram,
      event.currentTarget.getBoundingClientRect(),
      kind,
      event.clientX,
      event.clientY,
    );
    state.current = next;
    setIndex(next.index);
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) {
      reset();
      return;
    }
    // On touch, the compatibility mousedown after pointerup otherwise
    // blurs the range and clears the just-pinned day. Vertical scrolling
    // stays native via touch-action on the chart.
    event.preventDefault();
    input.current?.focus({ preventScroll: true });
    if (event.pointerType === "mouse") {
      read(event, "hover");
      return;
    }
    pointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    read(event, "start");
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && pointer.current === null)
      read(event, "hover");
    else if (pointer.current === event.pointerId) read(event, "move");
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    read(event, "end");
  };
  const cancel = (event: PointerEvent<HTMLDivElement>) => {
    if (pointer.current === event.pointerId || event.pointerType === "mouse")
      reset();
  };

  const position = ({ x, y }: { x: number; y: number }) =>
    ({
      "--marker-x": `${(x / diagram.width) * 100}%`,
      top: `${(y / diagram.height) * 100}%`,
    }) as CSSProperties;
  const amount = reading?.amount ?? lead.amount;
  const split = amount.indexOf(",");
  const title = reading?.title ?? lead.name;
  const widest = line.readings.reduce(
    (longest, r) => (r.title.length > longest.length ? r.title : longest),
    lead.name,
  );
  const digits = Math.max(
    lead.amount.length,
    ...line.readings.map((r) => r.amount.length),
  );
  const size = {
    "--balance-width": Math.max(1, (digits - 5) * 0.68 + 1.85),
  } as CSSProperties;
  const axis = line.axis;

  return (
    <>
      <Link
        href={accountHref(lead.id)}
        ref={focusNext}
        aria-current={chosen ? "page" : undefined}
        className={cx(styles.lead, "state-layer focus-inset")}
      >
        <span className="sr-only">{lead.spoken}</span>
        <span aria-hidden className={styles.name} data-longest={widest}>
          <span>{title}</span>
        </span>
        <Icon name="chevron_right" size={20} className={styles.chevron} />
        <span
          aria-hidden
          className={cx(
            styles.balance,
            reading?.planned ? "num-pencil" : "num-ink",
          )}
          style={size}
        >
          {split < 0 ? (
            amount
          ) : (
            <>
              {amount.slice(0, split)}
              <small>{amount.slice(split)}</small>
            </>
          )}
        </span>
      </Link>
      <div
        className={styles.chart}
        data-short={diagram.short || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") onPointerMove(e);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") reset();
        }}
        onPointerUp={onPointerUp}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
      >
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${diagram.width} ${diagram.height}`}
          preserveAspectRatio="none"
        >
          {diagram.ink ? (
            <>
              <defs>
                <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="currentColor" stopOpacity=".3" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d={`${diagram.ink}V${diagram.height}H0Z`}
                fill={`url(#${gradient})`}
              />
              <path
                d={diagram.ink}
                className={styles.ink}
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
              />
            </>
          ) : null}
          {diagram.zero === null ? null : (
            <path
              d={`M0 ${diagram.zero}H${diagram.width}`}
              vectorEffect="non-scaling-stroke"
              stroke="currentColor"
              strokeOpacity=".45"
            />
          )}
          <path
            d={diagram.planned}
            className={styles.plan}
            strokeWidth="2"
            strokeDasharray="1 5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {today ? (
          <span aria-hidden className={styles.today} style={position(today)} />
        ) : null}
        {selected ? (
          <span
            aria-hidden
            className={styles.marker}
            style={position(selected)}
          />
        ) : null}
        {!reading ? (
          <span
            className={cx(styles.forecast, "num-pencil")}
            style={
              {
                "--planned-top": `${(diagram.labelY / diagram.height) * 100}%`,
              } as CSSProperties
            }
          >
            {axis.planned}
          </span>
        ) : null}
        <input
          ref={input}
          type="range"
          min={0}
          max={line.points.length - 1}
          step={1}
          value={current}
          aria-label={line.label}
          aria-valuetext={line.readings[current]?.spoken}
          onChange={(event) => choose(event.currentTarget.valueAsNumber)}
          onBlur={reset}
          onKeyDown={(event) => {
            if (event.altKey || event.metaKey || event.ctrlKey) return;
            const next = dayKey(line, state.current.index, event.key);
            if (next === undefined) return;
            event.preventDefault();
            choose(next);
          }}
        />
      </div>
      <div
        className={styles.axis}
        aria-hidden="true"
        data-reading={!!reading || undefined}
      >
        <span>{axis.start}</span>
        <span
          className={styles.tag}
          style={
            {
              "--today": today ? `${(today.x / diagram.width) * 100}%` : "50%",
            } as CSSProperties
          }
        >
          {axis.today}
        </span>
        <span>{axis.end}</span>
        {reading ? (
          <span className={styles.items}>{reading.detail}</span>
        ) : null}
      </div>
    </>
  );
}

"use client";

import {
  OBJECTS_COPY,
  type TicketDay,
  type TicketsView,
  type TicketView,
} from "@pocket/shared";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { OwnReveal } from "@/ui/plan/own-reveal";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { glideHeight } from "@/ui/system/glide-height";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { webSpring } from "@/ui/system/web-motion";
import { groupVars, iconOf, PENCIL } from "./look";
import { Spoken } from "./spoken";
import { daysInTwoRows } from "./ticket-rows";
import { TICKET_DATE, TICKET_STRIP } from "./ticket-strip";

/** Its place in a strip of one day's tickets; alone: none. */
type Joined = "first" | "middle" | "last" | undefined;

const placeOf = (i: number, count: number): Joined =>
  count === 1
    ? undefined
    : i === 0
      ? "first"
      : i === count - 1
        ? "last"
        : "middle";

/**
 * A payment or income still to come, torn off on its day (pocket-objects
 * § Ticket). The date is on the first of a day's strip. Opens its sheet.
 */
export function Ticket({
  ticket,
  day,
  joined,
  onOpen,
}: {
  ticket: TicketView;
  /** Its date; null on the next ones of the same day. */
  day: Pick<TicketDay, "number" | "weekday" | "month"> | null;
  joined?: Joined;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      data-ticket=""
      data-joined={joined}
      style={groupVars(ticket.color)}
      aria-haspopup="dialog"
      className="obj-object relative flex rounded-medium text-start active:brightness-95"
      onClick={onOpen}
    >
      <Spoken name={ticket.spoken}>
        {/* The target stays still: what lifts under a mouse is inside it. */}
        <span
          data-joined={joined}
          className="obj-ticket obj-lift flex flex-col"
        >
          <span className="obj-stub flex items-center gap-1.75 px-3 text-on-surface">
            {day ? (
              <span className="flex min-w-0 items-baseline gap-1.75">
                <span className={TICKET_DATE}>{day.number}</span>
                <span className="text-object-detail/4.5 font-medium">
                  {day.month ?? day.weekday}
                </span>
              </span>
            ) : null}
            <Icon
              name={iconOf(ticket.icon)}
              className="ms-auto opacity-80 [--icon-size:1.375rem]!"
            />
          </span>
          <span className="flex min-h-26 flex-1 flex-col p-3 text-on-surface">
            <span className="flex-1 text-object-label-loose/4.75 wrap-anywhere">
              {ticket.name}
            </span>
            <span className={cx(PENCIL.ticket, "whitespace-normal")}>
              {ticket.amount}
            </span>
            <span className="flex items-center gap-0.75 text-object-caption-loose text-pencil">
              <Icon
                name={iconOf(ticket.statusIcon)}
                size={16}
                className="[--icon-size:0.9375rem]!"
              />
              {ticket.status}
            </span>
          </span>
        </span>
      </Spoken>
    </button>
  );
}

/**
 * What is still to come, by day. On a phone, one row that scrolls sideways,
 * the next ticket showing at the edge; from 840 wide they wrap, two rows at
 * most until _Tout afficher (12)_. The last ticket leads to À venir.
 */
export function Tickets({
  view,
  allHref,
  datesEach = false,
  onOpen,
}: {
  view: TicketsView;
  /** _Voir les mois à venir_: the À venir screen (Home). Point's lock has no such tile. */
  allHref?: string;
  /** Every stub prints its date (Point's lock); Home's day shares one. */
  datesEach?: boolean;
  onOpen: (ticket: TicketView) => void;
}) {
  const row = useRef<HTMLUListElement>(null);
  const [everything, setEverything] = useState(false);
  // The days two rows hold; null: all of them. Undefined until measured.
  const [fits, setFits] = useState<number | null>();

  // biome-ignore lint/correctness/useExhaustiveDependencies: new tickets are measured again
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || everything) return;
    const measure = () => {
      const days = [...el.querySelectorAll<HTMLElement>("[data-day]")];
      for (const day of days) day.hidden = false;
      const wraps = getComputedStyle(el).flexWrap === "wrap";
      const next = wraps
        ? daysInTwoRows(
            days.map((day) =>
              [...day.querySelectorAll<HTMLElement>("[data-ticket]")].map((t) =>
                Math.round(t.getBoundingClientRect().top),
              ),
            ),
          )
        : null;
      days.forEach((day, i) => {
        day.hidden = next !== null && i >= next;
      });
      setFits(next);
    };
    measure();
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      measure();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [view, everything]);

  // _Tout afficher_: the strip opens its height, the days it hid fade in.
  const opened = useRef<{ from: number; days: Element[] } | null>(null);
  const showAll = () => {
    const el = row.current;
    if (el)
      opened.current = {
        from: el.offsetHeight,
        days: [...el.querySelectorAll(":scope > [hidden]")],
      };
    setEverything(true);
  };
  useLayoutEffect(() => {
    const open = opened.current;
    opened.current = null;
    if (!everything || !open || !row.current) return;
    glideHeight(row.current, open.from, true);
    for (const day of open.days)
      day.animate([{ opacity: 0 }, {}], webSpring("effects-default"));
  }, [everything]);

  const clipped = !everything && typeof fits === "number";
  return (
    <div>
      <OwnReveal show={view.nothing !== null}>
        <p className="pb-3 text-object-label-loose text-pencil">
          {view.nothing}
        </p>
      </OwnReveal>
      <ul ref={row} className={cx(TICKET_STRIP, "expanded:flex-wrap")}>
        {view.days.map((day, i) => (
          <li
            key={day.day}
            data-day=""
            hidden={clipped && i >= fits}
            className="snap-start"
          >
            <ul className="flex h-full expanded:flex-wrap">
              {day.tickets.map((ticket, at) => (
                <li key={ticket.id} className="flex">
                  <Ticket
                    ticket={ticket}
                    day={datesEach || at === 0 ? day : null}
                    joined={placeOf(at, day.tickets.length)}
                    onOpen={() => onOpen(ticket)}
                  />
                </li>
              ))}
            </ul>
          </li>
        ))}
        {/* Not a day: two rows are measured without it. */}
        {allHref ? (
          <li hidden={clipped} className="flex snap-start">
            <Link href={allHref} className="obj-object flex rounded-medium">
              <span className="obj-lift state-layer flex min-h-40 w-ticket flex-col items-center justify-center gap-1.5 rounded-medium p-3 text-center text-object-label text-primary ring-(length:--spacing-stroke-object) ring-outline-variant ring-inset expanded:w-ticket-wrapped">
                <Icon name="calendar_view_month" />
                {OBJECTS_COPY.allMonths}
              </span>
            </Link>
          </li>
        ) : null}
      </ul>
      {/* There from the first frame when it is needed; it moves after. */}
      {fits === undefined ? null : (
        <Reveal show={clipped}>
          <Button variant="text" className="-ms-4 mt-2" onClick={showAll}>
            {view.all}
          </Button>
        </Reveal>
      )}
    </div>
  );
}

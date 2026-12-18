// What every strip of tickets shares (Home, Point, À venir; FX-02).

/**
 * The locks' `.tix`: on a phone the row bleeds to both screen edges, its
 * first ticket on the page's 16px column; from 600px it scrolls inside the
 * column. A screen adds how it wraps from 840px.
 */
export const TICKET_STRIP =
  "obj-ticket-strip -mx-4 flex snap-x snap-proximity scroll-px-4 gap-object-gap overflow-x-auto px-4 pt-1 pb-1 [scrollbar-width:none] medium:mx-0 medium:scroll-px-0 medium:px-0 expanded:overflow-visible";

/** A stub's day (the locks' `.stub b`): its own tracking and axes. */
export const TICKET_DATE =
  "text-amount-ticket-date tracking-[-0.02em] [font-variation-settings:var(--text-amount-ticket-date--font-variation-settings)]";

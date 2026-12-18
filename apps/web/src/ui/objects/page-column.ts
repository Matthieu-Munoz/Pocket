// The two page geometries the locks share (findings ledger RC25), so a
// screen's title and pocket don't move when the tab changes.

/**
 * The month screens' column (Home, Activité, Plan): the page's 16px gutters
 * on a phone, 640px from 600, then the locks' 1056px page (`.wide .page`,
 * 32px gutters) from 840. A screen's own one-column content keeps its own
 * measure inside it (Home's `max-w-135` from expanded); Home's two columns live inside it.
 */
export const MONTH_COLUMN =
  "mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-264 expanded:px-8";

/**
 * The list-detail grid of Plan and its pages (Abonnements): the list at
 * 430px, the detail in the rest, 64px apart, from 1200 (the locks'
 * `.wide .cols`).
 */
export const LIST_DETAIL =
  "large:grid large:grid-cols-[minmax(0,26.875rem)_minmax(0,1fr)] large:items-start large:gap-16";

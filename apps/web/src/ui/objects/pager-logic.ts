// Which page of the pocket shows (pocket-objects § Pocket with pages). Pure;
// pocket-pager.tsx draws it.

/** A mouse drag turns the page past this many px. */
const DRAG = 50;

const inRange = (page: number, pages: number) =>
  Math.max(0, Math.min(pages - 1, page));

/** The page the row has been scrolled to. */
export const pageAt = (scrolled: number, width: number, pages: number) =>
  width > 0 ? inRange(Math.round(scrolled / width), pages) : 0;

/** Where a mouse drag of `moved` px leads; the same page when it is short. */
export const draggedTo = (moved: number, page: number, pages: number) =>
  Math.abs(moved) > DRAG ? inRange(page + (moved < 0 ? 1 : -1), pages) : page;

/** Where an arrow key on a dot leads; null: not a key of the dots, or no page there. */
export function keyPage(
  key: string,
  page: number,
  pages: number,
): number | null {
  const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
  const next = page + step;
  return step !== 0 && next >= 0 && next < pages ? next : null;
}

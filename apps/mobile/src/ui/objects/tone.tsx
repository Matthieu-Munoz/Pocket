// What the pocket is drawn on, for the parts inside it (pocket-objects
// § Pocket with pages): the brand blue this month, the page itself (an
// outline, nothing filled) for a month to come, night blue for a past one.
import { createContext, use } from "react";
import { useTheme } from "../theme";

export type PocketMonth = "current" | "future" | "past";

export const PocketMonthContext = createContext<PocketMonth>("current");

export type PocketInk = {
  month: PocketMonth;
  /** Words and real amounts. */
  content: string;
  /** Second words and planned amounts. */
  pencil: string;
};

export function usePocketInk(): PocketInk {
  const month = use(PocketMonthContext);
  const { colors, pocket } = useTheme();
  if (month === "future")
    return { month, content: colors.onSurface, pencil: pocket.pencil };
  if (month === "past")
    return { month, content: pocket.onPast, pencil: pocket.onPast };
  return { month, content: pocket.onBrand, pencil: pocket.brandPencil };
}

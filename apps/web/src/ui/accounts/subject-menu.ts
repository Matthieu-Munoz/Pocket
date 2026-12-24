// The one menu of an account, a pot, a loan or a split purchase: its ⋮ and a
// right click. Which items, their order and words: the shared `comptesMenu`.
import {
  archiveChoice,
  type ComptesAction,
  type ComptesMenuItem,
  type ComptesSubject,
  comptesMenu,
  comptesPage,
  COMPTES_COPY as copy,
  deleteChoice,
  type Id,
  type IsoDate,
  type LocalState,
  loanRemoval,
} from "@pocket/shared";
import { addHref } from "@/ui/add/add-href";
import type { IconName } from "@/ui/system/icon-names";
import type { MenuItem, MenuSection } from "@/ui/system/menu";
import { accountActivity } from "./comptes-links";

export type SubjectRun = (
  subject: ComptesSubject,
  item: ComptesMenuItem,
) => void;

const ICONS: Record<
  Exclude<ComptesAction["kind"], "add" | "visibility" | "move">,
  IconName
> = {
  correct: "tune",
  transfer: "swap_horiz",
  putIn: "add",
  takeOut: "remove",
  createPot: "savings",
  pay: "payments",
  pending: "pending",
  copyBalance: "notes",
  payments: "receipt_long",
  line: "edit_note",
  editLine: "edit_note",
  addPayment: "add",
  monthsAhead: "calendar_view_month",
  edit: "edit",
  archive: "archive",
  delete: "delete",
};

function iconOf({ action, label }: ComptesMenuItem): IconName {
  switch (action.kind) {
    case "add":
      return action.type === "expense" ? "north_east" : "south_west";
    case "visibility":
      // The state now, not the one the press gives.
      return action.starred ? "visibility_off" : "visibility";
    case "move":
      return label === copy.moveUp ? "expand_less" : "expand_more";
    default:
      return ICONS[action.kind];
  }
}

/** Where an item leads, when it leads somewhere: a link, not a press. */
function hrefOf({ kind, id }: ComptesSubject, action: ComptesAction) {
  switch (action.kind) {
    case "pay":
      return `/add#pot=${id}`;
    case "add":
      return addHref({ type: action.type, from: id });
    case "payments":
      return accountActivity({ kind: "line", id: action.lineId });
    case "line":
    case "editLine":
      return `/plan#line=${action.lineId}`;
    case "monthsAhead":
      return `/ahead#${kind}-${id}`;
    default:
      return undefined;
  }
}

/** The page an account's or a pot's menu is read from: with it selected. */
export function subjectPage(
  state: LocalState,
  today: IsoDate,
  { kind, id }: ComptesSubject,
) {
  return comptesPage(
    state,
    today,
    kind === "account" || kind === "pot" ? { kind, id } : undefined,
  );
}

/** Empty once the subject is gone: no menu opens. */
export function subjectSections(
  state: LocalState,
  today: IsoDate,
  subject: ComptesSubject,
  run: SubjectRun,
  page = subjectPage(state, today, subject),
): MenuSection[] {
  return (comptesMenu(state, page, subject) ?? []).map((group) => ({
    items: group.map((item): MenuItem => {
      const { label, action, checked, danger, blocked } = item;
      // Refused for now: a press says why, in its place.
      const href = blocked ? undefined : hrefOf(subject, action);
      return {
        label,
        icon: iconOf(item),
        checked,
        destructive: danger,
        ...(href ? { href } : { onSelect: () => run(subject, item) }),
      };
    }),
  }));
}

/** What _Archiver_ or _Supprimer_ asks, writes and takes back. A null
 * question goes at once. */
export function removalOf(
  state: LocalState,
  today: IsoDate,
  subject: ComptesSubject,
  action: "archive" | "delete",
) {
  const { kind, id } = subject;
  if (kind === "instalment") return null;
  const { bundle } = subjectPage(state, today, subject);
  if (kind === "loan") return loanRemoval(state, bundle, id);
  return action === "archive"
    ? archiveChoice(bundle, kind, id)
    : deleteChoice(state, bundle, kind, id);
}
export type Removal = NonNullable<ReturnType<typeof removalOf>>;

/** The account, pot, loan or purchase drawn under a right click, and the
 * link or bar that takes the focus back. */
export function subjectOf(
  state: LocalState,
  target: Element,
): { subject: ComptesSubject; row: HTMLElement } | null {
  // Another link, or the menu itself, keeps the browser's own.
  const link = target.closest<HTMLElement>("a, [popover]");
  const [, kind, id] =
    /^\/accounts#(account|pot)=([^&]+)$/.exec(
      link?.getAttribute("href") ?? "",
    ) ?? [];
  if (link && id)
    return {
      subject: { kind: kind as "account" | "pot", id: id as Id },
      row: link,
    };
  if (link) return null;
  const bar = target.closest<HTMLElement>("[data-bar]");
  const loan = bar?.getAttribute("data-bar") as Id | undefined;
  return bar && loan
    ? {
        subject: {
          kind: state.get("account", loan) ? "loan" : "instalment",
          id: loan,
        },
        row: bar.querySelector<HTMLElement>("[aria-expanded]") ?? bar,
      }
    : null;
}

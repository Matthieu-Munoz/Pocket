// A line's menu, one list for its row (right click, the context-menu key)
// and its editor's `more_vert` (plan.md § Line editor): what the line does
// this month, then the line itself, then a one-line group's own actions
// (P4), _Supprimer la ligne_ last after a divider. An action that can't be
// used now is left out (`null`). Pure.
import type { IconName } from "@/ui/system/icon-names";
import type { MenuItem, MenuSection } from "@/ui/system/menu";

type Action = (() => void) | null;

export type LineMenuActions = {
  /** The line's operations in the month shown. */
  operations: string;
  /** Add with the line set; null for a line no purchase goes on. */
  addExpense: string | null;
  takeFrom: Action;
  /** A purchase with no date, to the next month: _Déplacer en janvier_. */
  postpone: { label: string; onSelect: () => void } | null;
  skip: Action;
  /** The pot or the loan the line pays, in Comptes. */
  places: { name: string; href: string; icon: IconName }[];
  rename: () => void;
  duplicate: () => void;
  moveUp: Action;
  moveDown: Action;
  archive: () => void;
  remove: () => void;
  /** Its group's items when the line is its only row; else null. */
  group: MenuItem[] | null;
};

const item = (label: string, icon: IconName, onSelect: Action): MenuItem[] =>
  onSelect ? [{ label, icon, onSelect }] : [];

/** _Monter_ and _Descendre_, each left out at its edge: a line's, a group's. */
export const moveItems = (up: Action, down: Action): MenuItem[] => [
  ...item("Monter", "expand_less", up),
  ...item("Descendre", "expand_more", down),
];

export function lineMenuSections(a: LineMenuActions): MenuSection[] {
  return [
    {
      items: [
        {
          label: "Voir les opérations",
          icon: "receipt_long",
          href: a.operations,
        },
        ...(a.addExpense
          ? [
              {
                label: "Ajouter une dépense",
                icon: "add",
                href: a.addExpense,
              } satisfies MenuItem,
            ]
          : []),
        ...item("Prendre sur une autre ligne", "swap_vert", a.takeFrom),
        ...(a.postpone
          ? item(a.postpone.label, "redo", a.postpone.onSelect)
          : []),
        ...item("Pas ce mois-ci", "event_busy", a.skip),
        ...a.places.map(
          ({ name, href, icon }): MenuItem => ({
            label: `Voir ${name}`,
            icon,
            href,
          }),
        ),
      ],
    },
    {
      items: [
        ...item("Renommer", "edit", a.rename),
        ...item("Dupliquer", "splitscreen", a.duplicate),
        ...moveItems(a.moveUp, a.moveDown),
        ...item("Archiver la ligne", "inventory_2", a.archive),
      ],
    },
    ...(a.group ? [{ title: "Groupe", items: a.group }] : []),
    {
      items: [
        {
          label: "Supprimer la ligne",
          icon: "delete",
          destructive: true,
          onSelect: a.remove,
        },
      ],
    },
  ];
}

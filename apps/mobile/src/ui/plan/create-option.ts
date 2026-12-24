// The option at the end of a picker that makes what isn't there yet
// (`creations.ts` opens its editor).

/** Opens the editor; `then` gets the id of what it made, and isn't called when it is cancelled. */
export type Create = (then: (id: string) => void) => void;

/** The option that makes another: no id. */
export const NEW = "new-item";

type Option = { value: string; label: string };

/** The options, then the one that makes another, when the host can. */
export const withNew = (
  options: Option[],
  label: string,
  create: Create | undefined,
): Option[] => (create ? [...options, { value: NEW, label }] : options);

/** A picker's change: the choice, or once made, the new one. */
export const pickOrCreate = (
  value: string,
  create: Create | undefined,
  choose: (id: string) => void,
) => (value === NEW ? create?.(choose) : choose(value));

// Where an account, a pot and a loan open. Their own file: the pages that only
// lead there load none of Comptes. Pure.
import type { Id } from "@pocket/shared";

export const accountHref = (id: Id) => `/accounts#account=${id}`;
export const potHref = (id: Id) => `/accounts#pot=${id}`;
/** Its bar, open in Comptes' list. */
export const loanHref = (id: Id) => `/accounts#loan=${id}`;

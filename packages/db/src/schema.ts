// The data model is built in M1 (docs/spec/04-v1-scope.md, "M1. Foundations"),
// with the names in docs/spec/02-concepts.md: accounts, pots, groups, lines and
// their schedules, transactions, tags. Amounts are integer cents (see the
// @pocket/shared money helpers).
//
// Migration 0001 dropped the bootstrap placeholder (accounts with a currency,
// categories, transactions with a note): it predated the spec, contradicted
// its vocabulary, and no code read or wrote it.
export {};

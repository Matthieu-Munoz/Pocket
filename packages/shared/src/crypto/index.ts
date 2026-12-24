// local-first crypto (design §6): one provider, records, slots, the phrase,
// envelopes, pairing and backup files. The self-test and its vectors (the
// fixed test key) have their own entry points, `@pocket/shared/crypto/selftest`
// and `@pocket/shared/crypto/vectors`, so a release bundle never holds them.
export * from "./backup";
export * from "./bytes";
export * from "./envelope";
export * from "./file";
export * from "./keys";
export * from "./pairing";
export * from "./pairing-path";
export * from "./phrase";
export * from "./provider";
export * from "./types";

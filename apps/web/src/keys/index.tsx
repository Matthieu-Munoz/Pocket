"use client";
// Lane keys-ux (local-first, wave LC): the 12 words, pairing and unlocking,
// _Appareils_ and the status part of _Synchronisation_. Screens render these;
// the (app) layout renders `KeyRoot` (`@/keys/root`, server) around them.
export { DevicesSection } from "./devices-section";
export { KeyGate, useKeysDevice } from "./gate";
export { KitPage, PhraseScreen } from "./phrase";
export { SyncSection } from "./sync-section";

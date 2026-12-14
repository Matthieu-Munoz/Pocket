// Lane local-only (local-first, wave LD): Cloud Sync on and off, and the data
// home (design §8; docs/design/screens/sync.md). The keys gate renders
// `SyncModeGate` around the app; _Synchronisation_ renders `SyncSwitch`.
export { downloadPlainExport } from "./export-plain";
export { SyncModeGate, useSyncMode } from "./gate";
export { SyncSwitch } from "./turn-off";

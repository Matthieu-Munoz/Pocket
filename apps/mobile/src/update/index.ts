// The in-app update (Phase 6, lane apk-update). Stubs from wave K so other
// lanes compile against it; the apk-update lane replaces them.

/** _Réglages_' version row (_Pocket [version] ([build])_). Renders nothing until the lane lands. */
export function VersionRow(): null {
  return null;
}

/** The launch check (at most every 6 hours). A no-op until the lane lands. */
export function useUpdateCheck(): void {}

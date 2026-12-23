// The kept draft on this phone (kept-draft.ts), and the Pocket open now.
import type { Id } from "@pocket/shared";
import * as SecureStore from "expo-secure-store";
import { localController } from "@/data/local-store/device";
import { createKeptDraft } from "./kept-draft";

export const keptDraft = createKeptDraft(SecureStore);

export function openPocketId(): Id | null {
  const phase = localController().getPhase();
  return phase.phase === "ready" ? phase.store.meta.pocketId : null;
}

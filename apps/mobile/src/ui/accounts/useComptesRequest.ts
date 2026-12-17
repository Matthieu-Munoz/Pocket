import { type Id, idSchema } from "@pocket/shared";
import {
  router,
  useFocusEffect,
  useIsFocused,
  useLocalSearchParams,
} from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { BackHandler } from "react-native";
import { PENDING_SECTION } from "../activity/routes";
import { useSessionStore } from "../session-store";
import { showPendingRequest } from "./routes";

export type ComptesRequest =
  | { kind: "loan"; id: Id }
  | { kind: "pending"; id: Id }
  | { kind: "top" };

type Params = {
  loan?: string | string[];
  pending?: string | string[];
  section?: string | string[];
};

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Pass null while the list loads. A pending id can be inside the count:
 * give it to comptesRead before looking for the slip. A stale id leaves
 * slips.focusId null and the screen at the top.
 */
export function useComptesRequest(
  loanIds: readonly Id[] | null,
  onRequest: (request: ComptesRequest) => void,
) {
  const params = useLocalSearchParams<Params>();
  const pending = one(params.pending);
  const loan = one(params.loan);
  const section = one(params.section) === PENDING_SECTION;
  const [session] = useSessionStore(showPendingRequest);
  const focused = useIsFocused();
  const consumed = useRef<string | null>(null);
  useEffect(() => {
    const key =
      pending !== undefined
        ? `pending:${pending}`
        : loan !== undefined
          ? `loan:${loan}`
          : section
            ? PENDING_SECTION
            : session
              ? `session:${session}`
              : null;
    if (key === null) {
      consumed.current = null;
      return;
    }
    if (!focused || !loanIds || consumed.current === key) return;
    // setParams is asynchronous. A refresh or a second effect must not
    // restore a panel the person has already closed.
    consumed.current = key;
    if (pending !== undefined || loan !== undefined || section) {
      router.setParams({
        ...(pending !== undefined && { pending: undefined }),
        ...(loan !== undefined && { loan: undefined }),
        ...(section && { section: undefined }),
      });
    }
    if (session) showPendingRequest.set(0);
    const id = idSchema.safeParse(pending ?? loan);
    if (id.success && pending !== undefined)
      onRequest({ kind: "pending", id: id.data });
    else if (id.success && loanIds.includes(id.data))
      onRequest({ kind: "loan", id: id.data });
    else onRequest({ kind: "top" });
  }, [pending, loan, section, session, focused, loanIds, onRequest]);
}

/** A pushed transaction, editor or search gets Back before the inline loan. */
export function useLoanBack(open: boolean, close: () => void) {
  useFocusEffect(
    useCallback(() => {
      if (!open) return;
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          close();
          return true;
        },
      );
      return () => subscription.remove();
    }, [open, close]),
  );
}

import { router, usePreventRemove } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { leaveGate } from "./editor-writes";

export function backFromEditor() {
  if (router.canGoBack()) router.back();
  else router.replace("/plan");
}

// Native dismissal, a confirmed Back and a completed write may arrive in
// either order, even during the same render. Only the first owns this route.
export function usePlanExit() {
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const exit = useCallback((navigate: () => void) => {
    if (!active.current) return;
    active.current = false;
    navigate();
  }, []);
  return { active, exit };
}

export function useEditorExit(dirty: boolean) {
  const { exit, active } = usePlanExit();
  const [left, setLeft] = useState(false);
  const [afterGone] = useState(leaveGate);
  useEffect(() => () => afterGone.gone(), [afterGone]);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const keep = () => {
    pending.current = null;
    setDiscard(null);
  };
  const ask = (go: () => void) => {
    if (!active.current || pending.current) return;
    pending.current = go;
    setDiscard(() => () => {
      if (pending.current === go) go();
    });
  };
  const finish = (go: () => void) =>
    exit(() => {
      keep();
      setLeft(true);
      go();
    });
  // A blocked action may belong to a parent navigator. Replay exactly that
  // action on approval, never substitute a fresh Back.
  const disablePrevention = usePreventRemove(dirty && !left, ({ repeat }) => {
    ask(() => finish(repeat));
  });
  const leave = (then?: () => void) =>
    finish(() => {
      if (then) afterGone.arm(then);
      disablePrevention();
      backFromEditor();
    });
  const close = () => (dirty ? ask(leave) : leave());
  return { active, leave, close, discard, keep };
}

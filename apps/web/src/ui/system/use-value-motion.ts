"use client";
import { useLayoutEffect, useRef } from "react";
import { webSpring } from "@/ui/system/web-motion";
// Only the new value is present. A burst of edits shares one opacity
// envelope so the value never repeatedly blanks out as the person types.
export function useValueFade<T extends HTMLElement>(
  value: string | number | undefined,
) {
  const ref = useRef<T>(null);
  const previous = useRef(value);
  const running = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const changed = previous.current !== value;
    previous.current = value;
    const node = ref.current;
    if (!node) {
      running.current?.cancel();
      running.current = null;
      return;
    }
    if (!changed || running.current?.playState === "running") return;
    const { duration, easing } = webSpring("effects-default");
    running.current = node.animate([{ opacity: 0.75 }, { opacity: 1 }], {
      duration,
      easing,
    });
  }, [value]);
  useLayoutEffect(
    () => () => {
      running.current?.cancel();
    },
    [],
  );
  return ref;
}

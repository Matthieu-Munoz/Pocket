"use client";
import { useEffect, useRef } from "react";
import { clockValue } from "@/ui/system/motion-clock";
import { CLOSE_TEXT } from "./close-copy";

// All silhouettes share the same vertices so the browser can interpolate
// them on a single clock. Close the cycle on the exact starting shape.
function outline(lobes: number) {
  const points = Array.from({ length: 64 }, (_, i) => {
    const a = (i * Math.PI) / 32;
    const radius = 36 + 6 * Math.cos(lobes * a);
    return `${(50 + radius * Math.cos(a)).toFixed(2)}% ${(50 + radius * Math.sin(a)).toFixed(2)}%`;
  });
  return `polygon(${points.join(",")})`;
}

const shapes = [4, 5, 6, 7, 8, 3, 2, 4].map((lobes, i) => ({
  clipPath: outline(lobes),
  transform: `rotate(${i * 180}deg)`,
}));

function LoadingMark() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    let play: Animation | undefined;
    const sync = () => {
      play?.cancel();
      if (preference.matches || document.hidden) return;
      play = el.animate(shapes, {
        duration:
          (clockValue("--duration-loader-spin") * (shapes.length - 1)) / 2,
        iterations: Infinity,
      });
    };
    sync();
    preference.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      play?.cancel();
      preference.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return (
    <span
      aria-hidden
      ref={ref}
      className="size-12 bg-primary"
      style={{ clipPath: shapes[0]?.clipPath }}
    />
  );
}

/**
 * Loading (month-close.md § States): an indicator centered, and _Calcul du
 * mois…_ after 2 s (it fades in once the mark has made its two turns; the
 * status says it at once to screen readers).
 */
export function CloseLoading() {
  return (
    // `data-skeleton`: the page arrives after it, not with it (ScreenArrival).
    <div
      data-skeleton=""
      className="mx-auto flex min-h-96 w-full flex-col items-center justify-center gap-4 px-4 medium:max-w-180"
    >
      <LoadingMark />
      <p
        role="status"
        className="pocket-arrive text-body-medium text-on-surface-variant [animation-delay:calc(2*var(--duration-loader-spin))]!"
      >
        {CLOSE_TEXT.loading}
      </p>
    </div>
  );
}

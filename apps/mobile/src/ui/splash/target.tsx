// The brand surface the animated splash shrinks into on exit (rebrand spec
// § The animated splash). A screen with one registers it; with none, the
// splash cross-fades out.
import {
  type ComponentRef,
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import type { View } from "react-native";

/** A mounted View, as a ref holds it (it can measure itself). */
export type ViewInstance = ComponentRef<typeof View>;

export type SplashTarget = {
  ref: RefObject<ViewInstance | null>;
  /** The surface's color, so the splash's background can turn into it. */
  color: string;
};

type Registry = {
  set(target: SplashTarget): void;
  clear(target: SplashTarget): void;
  current(): SplashTarget | null;
};

const SplashTargetContext = createContext<Registry | null>(null);

export function SplashTargetProvider({ children }: { children: ReactNode }) {
  const target = useRef<SplashTarget | null>(null);
  const registry = useMemo<Registry>(
    () => ({
      set: (t) => {
        target.current = t;
      },
      clear: (t) => {
        if (target.current === t) target.current = null;
      },
      current: () => target.current,
    }),
    [],
  );
  return (
    <SplashTargetContext.Provider value={registry}>
      {children}
    </SplashTargetContext.Provider>
  );
}

/** The registry, for AnimatedSplash. */
export function useSplashTargets(): Registry | null {
  return useContext(SplashTargetContext);
}

/**
 * Registers `ref` (a brand surface of `color`) while the screen is mounted;
 * a null color registers nothing (another card of the screen does).
 */
export function useSplashTarget(
  ref: RefObject<ViewInstance | null>,
  color: string | null,
) {
  const registry = useContext(SplashTargetContext);
  useEffect(() => {
    if (!registry || color === null) return;
    const target = { ref, color };
    registry.set(target);
    return () => registry.clear(target);
  }, [registry, ref, color]);
}

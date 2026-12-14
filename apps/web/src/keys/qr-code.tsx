// The pairing code on its light tile, in every theme (pairing.md: a camera
// reads it): the fixed secondary colours, which don't change with the theme.
// A decorative image to a screen reader (a text alternative would read its
// secret out); the steps say what to do with it.
import { qrMatrix, qrPath } from "@pocket/shared";
import { useMemo } from "react";

/** Modules of light border around the code (the quiet zone). */
const QUIET = 3;

export function QrCode({
  text,
  testDoor,
}: {
  text: string;
  testDoor: boolean;
}) {
  const { size, d } = useMemo(() => {
    const m = qrMatrix(text);
    return { size: m.size, d: qrPath(m) };
  }, [text]);
  const box = size + QUIET * 2;
  return (
    <div
      className="rounded-large bg-secondary-fixed p-2"
      data-pairing-code={testDoor ? text : undefined}
    >
      <svg
        aria-hidden
        viewBox={`${-QUIET} ${-QUIET} ${box} ${box}`}
        className="block size-56 fill-on-secondary-fixed"
        shapeRendering="crispEdges"
      >
        <path d={d} />
      </svg>
    </div>
  );
}

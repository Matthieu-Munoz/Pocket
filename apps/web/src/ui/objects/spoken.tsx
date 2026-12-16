import type { ReactNode } from "react";

/**
 * Inside an object you press: what it says is its name (_507 euros 85_), and
 * what it draws (_507,85 €_) is for the eye. A name given by `aria-label`
 * would hide the drawn words from who speaks them to press it (WCAG 2.5.3).
 * The object is positioned, so the hidden words stay in it. The box-less
 * wrapper passes the object's corners on to the fills that inherit them.
 */
export function Spoken({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return (
    <>
      <span className="sr-only">{name}</span>
      <span aria-hidden className="contents rounded-[inherit]">
        {children}
      </span>
    </>
  );
}

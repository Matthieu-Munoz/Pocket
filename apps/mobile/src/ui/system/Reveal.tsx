// Something that appears in the flow and pushes what is under it: an error
// line, a note, a button that a choice brings (06-motion § Other changes).
// Its height opens on `standard.spatialDefault` while it fades in
// (`effectsDefault`), and it is gone within the 150 ms of `exit`, its last
// content kept, out of reach and out of TalkBack. Drawn open, it is still.
// Reduced motion: the fade alone, and the layout takes its new height at
// once. Asked back on its way out, it turns round.
//
//   <Reveal open={Boolean(error)}>
//     <FormErrorLine message={error} />
//   </Reveal>
//
// In a parent with a `gap`, pass the same `gap`: it opens and closes with the
// content, instead of jumping in when the empty frame mounts.
import type { ReactNode } from "react";
import { Fold, REVEAL } from "./fold";

export type RevealProps = {
  open: boolean;
  gap?: number;
  /** May already be empty when `open` turns false: the last one leaves. */
  children: ReactNode;
};

export function Reveal(props: RevealProps) {
  return <Fold how={REVEAL} {...props} />;
}

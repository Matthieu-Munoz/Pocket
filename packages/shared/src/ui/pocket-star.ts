// The star that puts an account on Home (07-iconography § The star): the
// pocket mark, its bar and body apart, with a five-pointed star on the body.
// On: a filled body and its star in the swipe's yellow. Off: the body's
// outline and a star in the same color.
import { POCKET_GLYPH } from "../brand";

const cut = POCKET_GLYPH.d.indexOf("ZM") + 1;

/** The star's points around (54, 60) in the glyph's own units. */
function star(outer: number, inner: number): string {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI * i) / 5 - Math.PI / 2;
    const x = 54 + r * Math.cos(angle);
    const y = 60 + r * Math.sin(angle);
    return `${x.toFixed(3)} ${y.toFixed(3)}`;
  });
  return `M${points.join("L")}Z`;
}

export const POCKET_STAR = {
  viewBox: POCKET_GLYPH.viewBox,
  bar: POCKET_GLYPH.d.slice(0, cut),
  body: POCKET_GLYPH.d.slice(cut),
  star: star(9, 4.2),
  /** The off state's outline, in the glyph's units (about 2 px at 24). */
  stroke: 3,
} as const;

/** Here, not with Home's words: Comptes loads the star without Home's pages. */
export const STAR_COPY = {
  /** A toggle, named by what it shows. */
  star: (name: string) => `Afficher ${name} à l’accueil`,
  /** The main account's: always on. */
  main: (name: string) => `${name} est toujours à l’accueil`,
} as const;

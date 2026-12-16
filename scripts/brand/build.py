"""Build every Pocket brand asset from one geometry definition.

Run through scripts/brand/build.sh (pnpm brand), which sets up the Python
environment and checks the command-line tools. Spec:
docs/design/07-iconography.md and docs/design/05-shape-elevation.md.

Outputs (all committed):
  apps/mobile/assets/brand/   SVG masters
  apps/mobile/assets/images/  app icon layers, splash, favicon, notification and shortcut icons
  apps/mobile/assets/fonts/   static Google Sans Flex instances (Android)
  apps/web/src/app/           favicon.ico, icon.svg, apple-icon.png
  packages/shared/src/brand.ts  the shape, glyph and wordmark paths for code
"""

from __future__ import annotations

import hashlib
import json
import math
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path(__file__).resolve().parent / ".cache"
BRAND = ROOT / "apps/mobile/assets/brand"
IMAGES = ROOT / "apps/mobile/assets/images"
FONTS = ROOT / "apps/mobile/assets/fonts"
WEB_APP = ROOT / "apps/web/src/app"
SHARED_BRAND_TS = ROOT / "packages/shared/src/brand.ts"

# Google Sans Flex, pinned to a google/fonts commit and checksum (OFL 1.1, no reserved names).
FONT_COMMIT = "fa826bb2a3e26df8c1bee99351fc0d039aeed7d2"
FONT_BASE = f"https://raw.githubusercontent.com/google/fonts/{FONT_COMMIT}/ofl/googlesansflex"
FONT_FILES = {
    "GoogleSansFlex[ROND,opsz,slnt,wdth,wght].ttf": "a9ac770798857d5e8ac593ced42b22e40a7c08cec98319f92b0eccc2783a77ba",
    "OFL.txt": "fc13d69f63e36d284b6e383d4d1463d8ad404f0aa065e57cf961252d51063137",
}


# --------------------------------------------------------------------------
# Colors: read from the canonical tokens, never typed here.
# --------------------------------------------------------------------------

TOKENS = json.loads((ROOT / "docs/design/tokens.json").read_text())


def role(name: str, scheme: str = "light") -> str:
    return TOKENS["color"]["role"][name][scheme]["$value"].upper()


ENCRE = role("primary")  # #3A47E7
ENCRE_DARK = role("primary", "dark")  # #BEC2FF
SURLIGNEUR = role("tertiaryContainer")  # #FFE255
PAGE = role("surface")  # #FAF9F9
PAGE_DARK = role("surface", "dark")  # #121414
WHITE = role("onPrimary")  # #FFFFFF


# --------------------------------------------------------------------------
# Geometry
# --------------------------------------------------------------------------


def n(v: float) -> str:
    """Compact number for SVG paths."""
    s = f"{v:.3f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def pt(p: tuple[float, float]) -> str:
    return f"{n(p[0])} {n(p[1])}"


# The pocket shape: Material 3 Expressive "Arch" turned 180 degrees. Arch is a
# square whose two top corners are fully round (clamped to a semicircle) and
# whose bottom corners use 20% rounding of the unit circumradius, i.e. 0.2/sqrt(2)
# = 14.1% of the side. Turned over: flat top with small corners, round bottom.
TOP_CORNER = 0.2 / math.sqrt(2)


class Pocket:
    """The pocket outline as a sequence of line and arc segments (clockwise)."""

    def __init__(self, x: float, y: float, w: float):
        self.x, self.y, self.w = x, y, w
        r = TOP_CORNER * w
        big = w / 2
        self.r = r
        # (kind, data): line -> (p0, p1); arc -> (center, radius, a0, a1) in degrees, y down.
        self.segments = [
            ("line", ((x + r, y), (x + w - r, y))),
            ("arc", ((x + w - r, y + r), r, -90.0, 0.0)),
            ("line", ((x + w, y + r), (x + w, y + big))),
            ("arc", ((x + big, y + big), big, 0.0, 90.0)),
            ("arc", ((x + big, y + big), big, 90.0, 180.0)),
            ("line", ((x, y + big), (x, y + r))),
            ("arc", ((x + r, y + r), r, 180.0, 270.0)),
        ]

    @staticmethod
    def point(seg, t: float) -> tuple[float, float]:
        kind, data = seg
        if kind == "line":
            (x0, y0), (x1, y1) = data
            return (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)
        (cx, cy), rad, a0, a1 = data
        a = math.radians(a0 + (a1 - a0) * t)
        return (cx + rad * math.cos(a), cy + rad * math.sin(a))

    @staticmethod
    def seg_path(seg, t0: float, t1: float) -> str:
        """Path command drawing seg from t0 to t1 (pen already at t0)."""
        kind, data = seg
        end = Pocket.point(seg, t1)
        if kind == "line":
            return f"L{pt(end)}"
        rad = data[1]
        return f"A{n(rad)} {n(rad)} 0 0 1 {pt(end)}"

    def path(self) -> str:
        d = f"M{pt(self.point(self.segments[0], 0))}"
        for seg in self.segments:
            d += self.seg_path(seg, 0, 1)
        return d + "Z"


def rotate(p, c, deg):
    a = math.radians(deg)
    x, y = p[0] - c[0], p[1] - c[1]
    return (c[0] + x * math.cos(a) - y * math.sin(a), c[1] + x * math.sin(a) + y * math.cos(a))


def rounded_rect_path(cx, cy, w, h, rx, deg) -> str:
    """A rounded rectangle centred on (cx, cy), rotated by deg, as one path."""
    x0, y0, x1, y1 = cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2
    pts = [
        (x0 + rx, y0), (x1 - rx, y0), (x1, y0 + rx), (x1, y1 - rx),
        (x1 - rx, y1), (x0 + rx, y1), (x0, y1 - rx), (x0, y0 + rx),
    ]  # fmt: skip
    p = [rotate(q, (cx, cy), deg) for q in pts]
    a = f"A{n(rx)} {n(rx)} 0 0 1 "
    return (
        f"M{pt(p[0])}L{pt(p[1])}{a}{pt(p[2])}L{pt(p[3])}{a}{pt(p[4])}"
        f"L{pt(p[5])}{a}{pt(p[6])}L{pt(p[7])}{a}{pt(p[0])}Z"
    )


def filleted_polygon(pts, radii, edges=None) -> str:
    """Closed path through pts, corner i rounded with radii[i] (0: sharp).

    edges maps i to the path commands that replace the straight edge from
    pts[i] to pts[i + 1] (the corners at both its ends must be sharp).
    """
    edges = edges or {}
    k = len(pts)
    corners = []  # (tangent point in, tangent point out, arc command or None)
    for i, v in enumerate(pts):
        r = radii[i]
        if r <= 0:
            corners.append((v, v, None))
            continue
        prev, nxt = pts[i - 1], pts[(i + 1) % k]
        u1 = (prev[0] - v[0], prev[1] - v[1])
        u2 = (nxt[0] - v[0], nxt[1] - v[1])
        l1, l2 = math.hypot(*u1), math.hypot(*u2)
        u1, u2 = (u1[0] / l1, u1[1] / l1), (u2[0] / l2, u2[1] / l2)
        half = math.acos(max(-1.0, min(1.0, u1[0] * u2[0] + u1[1] * u2[1]))) / 2
        d = r / math.tan(half)
        t_in = (v[0] + u1[0] * d, v[1] + u1[1] * d)
        t_out = (v[0] + u2[0] * d, v[1] + u2[1] * d)
        turn = (v[0] - prev[0]) * (nxt[1] - v[1]) - (v[1] - prev[1]) * (nxt[0] - v[0])
        corners.append((t_in, t_out, f"A{n(r)} {n(r)} 0 0 {1 if turn > 0 else 0} "))
    d = f"M{pt(corners[0][1])}"
    for i in range(k):
        j = (i + 1) % k
        d += edges[i] if i in edges else f"L{pt(corners[j][0])}"
        if corners[j][2]:
            d += corners[j][2] + pt(corners[j][1])
    return d + "Z"


# The mark, on the 108 x 108 dp adaptive icon canvas (07-iconography.md).
# The bar is a pill exactly as long as the pocket is wide (flush), tilted -4 deg.
# The pocket is cut parallel to the bar, a seam below it, and both of its new
# top corners (shoulders) get the same small rounding.
CANVAS = 108.0
POCKET_W = 36.0
BAR_W, BAR_H, BAR_DEG = POCKET_W, 6.0, -4.0
BAR_RX = BAR_H / 2
SHOULDER = 2.5  # rounding of the pocket's two top corners under the seam
SEAM = 2.0  # the gap between bar and pocket, in every version
# The mark is placed by its weight, not its box: the round bottom narrows and the
# bar sits on top, so the ink is top-heavy and a box-centred mark looks high.
# Its ink centroid sits this far below the canvas centre (tuned by eye).
WEIGHT_DROP = 1.6
POCKET_X = (CANVAS - POCKET_W) / 2


def _bar_top(cy: float) -> float:
    """Highest point of the pill bar centred at height cy."""
    ys = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            p = (sx * (BAR_W / 2 - BAR_RX), sy * (BAR_H / 2 - BAR_RX))
            ys.append(rotate(p, (0, 0), BAR_DEG)[1])
    return cy + min(ys) - BAR_RX


def _ink_centroid_y(top: float, seam: float = SEAM, step: float = 0.05) -> float:
    """Vertical centre of the mark's ink (bar + pocket) with the pocket's top at
    `top`, sampled on a grid. The shoulders' small rounding is left out."""
    cx, cy = CANVAS / 2, top
    half = BAR_W / 2 - BAR_RX
    big = POCKET_W / 2
    mid = top + big
    cut = BAR_H / 2 + seam
    total = weighted = 0.0
    y = _bar_top(cy)
    while y <= top + POCKET_W:
        x = POCKET_X - BAR_RX
        while x <= POCKET_X + POCKET_W + BAR_RX:
            lx, ly = rotate((x, y), (cx, cy), -BAR_DEG)
            lx, ly = lx - cx, ly - cy
            in_bar = math.hypot(lx - max(-half, min(half, lx)), ly) <= BAR_RX
            in_body = (
                ly > cut
                and POCKET_X <= x <= POCKET_X + POCKET_W
                and (y <= mid or math.hypot(x - cx, y - mid) <= big)
            )
            if in_bar or in_body:
                total += 1
                weighted += y
            x += step
        y += step
    return weighted / total


# The bar sits centred on the pocket's top edge (shifting it moves the centroid
# by the same amount, so one measure at top 0 places it).
POCKET_Y = CANVAS / 2 + WEIGHT_DROP - _ink_centroid_y(0.0)


class Mark:
    def __init__(self, seam: float = SEAM):
        self.pocket = Pocket(POCKET_X, POCKET_Y, POCKET_W)
        self.bar_c = (CANVAS / 2, POCKET_Y)
        self.seam = seam

    def bar(self) -> str:
        return rounded_rect_path(*self.bar_c, BAR_W, BAR_H, BAR_RX, BAR_DEG)

    def body(self) -> str:
        """The pocket below the seam: its top cut parallel to the bar, both
        shoulders rounded alike, then the pocket's straight sides and round bottom."""
        cx, cy = self.bar_c
        x, w = self.pocket.x, self.pocket.w
        slope = math.tan(math.radians(BAR_DEG))
        # The cut: parallel to the bar, (half its height + the seam) below its centre line.
        cut_y = cy + (BAR_H / 2 + self.seam) / math.cos(math.radians(BAR_DEG))
        left, right = cut_y + (x - cx) * slope, cut_y + (x + w - cx) * slope
        big = w / 2
        mid = self.pocket.y + big  # where the sides meet the round bottom
        pts = [(x, left), (x + w, right), (x + w, mid), (x, mid)]
        bottom = (
            f"A{n(big)} {n(big)} 0 0 1 {pt((x + big, mid + big))}"
            f"A{n(big)} {n(big)} 0 0 1 {pt((x, mid))}"
        )
        return filleted_polygon(pts, [SHOULDER, SHOULDER, 0, 0], {2: bottom})

    def glyph(self) -> str:
        """Single-color glyph: bar + seam + pocket."""
        return self.bar() + self.body()

    def bbox(self) -> tuple[float, float, float, float]:
        cy = self.bar_c[1]
        reach = max(
            abs(rotate((sx * (BAR_W / 2 - BAR_RX), 0), (0, 0), BAR_DEG)[0]) + BAR_RX
            for sx in (-1, 1)
        )
        x0 = min(self.pocket.x, CANVAS / 2 - reach)
        x1 = max(self.pocket.x + self.pocket.w, CANVAS / 2 + reach)
        return x0, _bar_top(cy), x1, self.pocket.y + self.pocket.w


def square_box(bbox, pad: float) -> tuple[float, float, float]:
    """A square (x, y, size) around bbox with pad on the longest side."""
    x0, y0, x1, y1 = bbox
    size = max(x1 - x0, y1 - y0) + 2 * pad
    return ((x0 + x1) / 2 - size / 2, (y0 + y1) / 2 - size / 2, size)


# The animated splash (rebrand spec § The animated splash). The coin falls at
# COIN_AT of the bar's length from its left end and is COIN_R of the bar long.
COIN_AT, COIN_R = 0.55, 0.175
SPLASH_DIP = 4.0  # room under the pocket for the landing dip and its overshoot


def splash_mark(mark: "Mark") -> dict:
    """Everything the animated splash needs, in the static splash's units."""
    gx, gy, gs = square_box(mark.bbox(), 0)
    cx, cy = mark.bar_c
    bar_from = rotate((cx - BAR_W / 2, cy), (cx, cy), BAR_DEG)
    bar_to = rotate((cx + BAR_W / 2, cy), (cx, cy), BAR_DEG)
    coin_r = COIN_R * BAR_W
    coin_x = bar_from[0] + (bar_to[0] - bar_from[0]) * COIN_AT
    # The body's top edge (the seam under the bar) at the coin's x.
    seam = BAR_H / 2 + mark.seam
    slope = math.tan(math.radians(BAR_DEG))
    opening_y = cy + seam / math.cos(math.radians(BAR_DEG)) + (coin_x - cx) * slope
    bottom_y = mark.pocket.y + mark.pocket.w
    coin_from = opening_y - 4 * coin_r
    coin_to = bottom_y - 2 * coin_r
    # Grow the mark's box evenly on every side, so the mark stays centred where
    # the native splash draws it and the coin's start and the dip fit inside.
    grow = max(gy - (coin_from - coin_r), bottom_y + SPLASH_DIP - (gy + gs)) + 2
    view = (gx - grow, gy - grow, gs + 2 * grow)
    return {
        "viewBox": f"{n(view[0])} {n(view[1])} {n(view[2])} {n(view[2])}",
        "markBox": f"{n(gx)} {n(gy)} {n(gs)} {n(gs)}",
        "body": mark.body(),
        "bar": mark.bar(),
        "barFrom": [float(n(v)) for v in bar_from],
        "barTo": [float(n(v)) for v in bar_to],
        "barHeight": BAR_H,
        "barRadius": BAR_RX,
        "openingY": float(n(opening_y)),
        "coinX": float(n(coin_x)),
        "coinR": float(n(coin_r)),
        "coinFromY": float(n(coin_from)),
        "coinToY": float(n(coin_to)),
        "bottomY": float(n(bottom_y)),
    }


# The favicon at tab sizes (16 and 32 px), drawn on the 16 px pixel grid. At
# 16 px the 72 dp tile makes one pixel 4.5 dp: the 2 dp seam would vanish and
# the -4 deg tilt would only blur the bar. Here every edge lands on a whole
# pixel: a flat 2 px bar, a 1 px seam, the pocket 10 px wide with its round
# bottom; the 32 px image is the same drawing at twice the size.
SMALL_VIEW = "0 0 16 16"


def small_favicon(classes: bool) -> str:
    x0, x1, bar_y, bar_h, body_y, big = 3, 13, 3, 2, 6, 5
    mid = body_y + 3  # where the sides meet the round bottom (bottom at 14)
    r = 0.5
    body = (
        f"M{x0 + r} {body_y}H{x1 - r}A{r} {r} 0 0 1 {x1} {body_y + r}V{mid}"
        f"A{big} {big} 0 0 1 {x0} {mid}V{body_y + r}A{r} {r} 0 0 1 {x0 + r} {body_y}Z"
    )
    if classes:
        tile, pocket, bar = 'class="tile"', 'class="pocket"', 'class="bar"'
    else:
        tile, pocket, bar = f'fill="{ENCRE}"', f'fill="{WHITE}"', f'fill="{SURLIGNEUR}"'
    return (
        f'<rect {tile} width="16" height="16" rx="3.5"/>\n'
        f'<rect {bar} x="{x0}" y="{bar_y}" width="{x1 - x0}" height="{bar_h}" rx="{bar_h / 2:g}"/>\n'
        f'<path {pocket} d="{body}"/>'
    )


def svg(view: str, body: str, extra: str = "") -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}"{extra}>\n{body}\n</svg>\n'
    )


# --------------------------------------------------------------------------
# SVG masters
# --------------------------------------------------------------------------


def build_svgs() -> dict[str, str]:
    mark = Mark()
    small = Mark(seam=4.0)  # wider seam that survives 24 dp (notification icon)
    full = f"0 0 {n(CANVAS)} {n(CANVAS)}"
    out: dict[str, str] = {}
    # Color versions use the same seam as the single-color glyph: the pocket
    # stops 2 dp under the bar, so the two never touch.
    color_body = mark.body()

    # The plain shape in a 100 unit box: the brand pocket's reference path.
    shape = Pocket(0, 0, 100).path()
    out["pocket-shape.svg"] = svg("0 0 100 100", f'<path fill="currentColor" d="{shape}"/>')
    # 96 dp, 2 dp outline stroke, no fill, inset by half the stroke. Kept, but
    # unused since the empty states fill their pocket (07-iconography).
    inset = Pocket(1, 1, 94).path()
    out["pocket-outline.svg"] = svg(
        "0 0 96 96",
        f'<path fill="none" stroke="currentColor" stroke-width="2" d="{inset}"/>',
    )

    gx, gy, gs = square_box(mark.bbox(), 0)
    glyph_view = f"{n(gx)} {n(gy)} {n(gs)} {n(gs)}"
    out["pocket-glyph.svg"] = svg(glyph_view, f'<path fill="currentColor" d="{mark.glyph()}"/>')

    fg = f'<path fill="{WHITE}" d="{color_body}"/>\n<path fill="{SURLIGNEUR}" d="{mark.bar()}"/>'
    out["app-icon-foreground.svg"] = svg(full, fg)
    out["app-icon-background.svg"] = svg(full, f'<rect width="{n(CANVAS)}" height="{n(CANVAS)}" fill="{ENCRE}"/>')
    out["app-icon-monochrome.svg"] = svg(full, f'<path fill="#000000" d="{mark.glyph()}"/>')
    out["app-icon.svg"] = svg(
        full, f'<rect width="{n(CANVAS)}" height="{n(CANVAS)}" fill="{ENCRE}"/>\n{fg}'
    )

    # Splash (rebrand): the app icon's mark open, the white pocket without its
    # Surligneur bar, in the closed mark's box (so it sits where the closed
    # mark would), no background. It is the animated splash's first frame,
    # which drops the coin in and closes the bar. app.json puts it on Encre
    # (light) and on the dark page (dark), so both images are the same.
    splash = f'<path fill="{WHITE}" d="{color_body}"/>'
    out["splash-icon.svg"] = svg(glyph_view, splash)
    out["splash-icon-dark.svg"] = svg(glyph_view, splash)

    # Notification small icon: white silhouette, 24 dp grid, 20 dp live area.
    sx, sy, ss = square_box(small.bbox(), 0)
    scale_pad = ss * 2 / 20  # 2 dp padding on a 24 dp icon
    notif_view = f"{n(sx - scale_pad)} {n(sy - scale_pad)} {n(ss + 2 * scale_pad)} {n(ss + 2 * scale_pad)}"
    out["notification-icon.svg"] = svg(notif_view, f'<path fill="#FFFFFF" d="{small.glyph()}"/>')

    # Web favicon: the mark on a rounded square (corner 22%) cut from the
    # adaptive icon's 72 dp visible area. Dark mode: Encre dark tile, page-dark pocket.
    tile = 72.0
    o = (CANVAS - tile) / 2
    style = (
        "<style>\n"
        f"  .tile {{ fill: {ENCRE}; }}\n  .pocket {{ fill: {WHITE}; }}\n  .bar {{ fill: {SURLIGNEUR}; }}\n"
        "  @media (prefers-color-scheme: dark) {\n"
        f"    .tile {{ fill: {ENCRE_DARK}; }}\n    .pocket {{ fill: {PAGE_DARK}; }}\n"
        "  }\n</style>"
    )
    tile_view = f"{n(o)} {n(o)} {n(tile)} {n(tile)}"
    # The SVG favicon is what browsers show in a tab (16 to 32 px), so it is the
    # small drawing, with the same dark-mode colours.
    out["favicon.svg"] = svg(SMALL_VIEW, f"<title>Pocket</title>\n{style}\n{small_favicon(classes=True)}")
    out["favicon-small.svg"] = svg(SMALL_VIEW, small_favicon(classes=False))
    out["favicon-light.svg"] = svg(
        tile_view,
        f'<rect x="{n(o)}" y="{n(o)}" width="{n(tile)}" height="{n(tile)}" rx="{n(tile * 0.22)}" fill="{ENCRE}"/>\n'
        f'<path fill="{WHITE}" d="{color_body}"/>\n<path fill="{SURLIGNEUR}" d="{mark.bar()}"/>',
    )
    # Apple touch icon: full bleed (iOS rounds it), same crop.
    out["apple-icon.svg"] = svg(
        tile_view,
        f'<rect x="{n(o)}" y="{n(o)}" width="{n(tile)}" height="{n(tile)}" fill="{ENCRE}"/>\n'
        f'<path fill="{WHITE}" d="{color_body}"/>\n<path fill="{SURLIGNEUR}" d="{mark.bar()}"/>',
    )

    # Quick-add launcher shortcut: Material Symbols Rounded "add" (wght 400) in
    # white on Encre. The symbol's plus spans 14 of its 24 units with a 2 unit
    # stroke; drawn here 40 dp wide on the 108 dp adaptive canvas.
    arm = 40.0
    stroke = arm * 2 / 14
    c = CANVAS / 2
    plus = (
        f'<path d="M{n(c - arm / 2 + stroke / 2)} {n(c)}H{n(c + arm / 2 - stroke / 2)}'
        f'M{n(c)} {n(c - arm / 2 + stroke / 2)}V{n(c + arm / 2 - stroke / 2)}" '
        f'stroke="{WHITE}" stroke-width="{n(stroke)}" stroke-linecap="round" fill="none"/>'
    )
    out["shortcut-add-foreground.svg"] = svg(full, plus)

    return out


# --------------------------------------------------------------------------
# Wordmark (outlined from the variable font)
# --------------------------------------------------------------------------

WORDMARK_TEXT = "pocket"
# 07-iconography.md: wght 650, ROND 100, wdth 105, tracking -1%. opsz 24 sits
# in the middle of its sizes (20 px sidebar to ~32 px on the login screen).
WORDMARK_AXES = {"wght": 650, "ROND": 100, "wdth": 105, "opsz": 24}
WORDMARK_TRACKING = -0.01


def build_wordmark(vf_path: Path) -> tuple[str, str]:
    import uharfbuzz as hb
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen

    blob = hb.Blob.from_file_path(str(vf_path))
    face = hb.Face(blob)
    font = hb.Font(face)
    font.set_variations(WORDMARK_AXES)
    upem = face.upem
    buf = hb.Buffer()
    buf.add_str(WORDMARK_TEXT)
    buf.guess_segment_properties()
    hb.shape(font, buf, {"kern": True, "liga": True})

    pen = SVGPathPen(None, ntos=n)
    x = 0.0
    last = len(buf.glyph_infos) - 1
    for i, (info, pos) in enumerate(zip(buf.glyph_infos, buf.glyph_positions)):
        # Flip y (font units are y up) and place on the baseline at y = 0.
        tpen = TransformPen(pen, (1, 0, 0, -1, x + pos.x_offset, -pos.y_offset))
        font.draw_glyph_with_pen(info.codepoint, tpen)
        x += pos.x_advance + (WORDMARK_TRACKING * upem if i < last else 0)

    d = pen.getCommands()
    # Tight ink box, measured with a bounds pen.
    from fontTools.pens.boundsPen import BoundsPen

    bpen = BoundsPen(None)
    x = 0.0
    for i, (info, pos) in enumerate(zip(buf.glyph_infos, buf.glyph_positions)):
        font.draw_glyph_with_pen(info.codepoint, TransformPen(bpen, (1, 0, 0, -1, x + pos.x_offset, -pos.y_offset)))
        x += pos.x_advance + (WORDMARK_TRACKING * upem if i < last else 0)
    x0, y0, x1, y1 = bpen.bounds
    view = f"{n(x0)} {n(y0)} {n(x1 - x0)} {n(y1 - y0)}"
    return view, d


# --------------------------------------------------------------------------
# Android font instances (03-typography.md, "Font files")
# --------------------------------------------------------------------------

# name -> axes. Words: ROND 0, wdth 100. Every axis is pinned.
FONT_INSTANCES = {
    "PocketText-Regular": {"wght": 400, "opsz": 16},
    "PocketText-Medium": {"wght": 500, "opsz": 16},
    "PocketText-Strong": {"wght": 550, "opsz": 16},
    "PocketText-SemiBold": {"wght": 600, "opsz": 16},
    "PocketText-Pencil": {"wght": 450, "slnt": -10, "opsz": 16},
    "PocketDisplay-Round": {"wght": 550, "ROND": 100, "opsz": 36},
    "PocketNum-Medium": {"wght": 500, "ROND": 60, "opsz": 16},
    "PocketNum-SemiBold": {"wght": 600, "ROND": 60, "opsz": 28},
    "PocketNum-Pencil": {"wght": 450, "ROND": 60, "slnt": -10, "opsz": 16},
    "PocketNum-PencilLarge": {"wght": 550, "ROND": 60, "slnt": -10, "opsz": 28},
    "PocketNum-PencilSemiBold": {"wght": 600, "ROND": 60, "slnt": -10, "opsz": 28},
    "PocketNum-Bold": {"wght": 700, "ROND": 60, "opsz": 24},
    "PocketNum-Black": {"wght": 900, "ROND": 60, "opsz": 24},
    "PocketNum-PencilBlack": {"wght": 900, "ROND": 60, "slnt": -10, "opsz": 24},
    "PocketHero-SemiBold": {"wght": 600, "wdth": 110, "ROND": 100, "opsz": 80},
    "PocketHero-Medium": {"wght": 550, "wdth": 110, "ROND": 100, "opsz": 36},
    "PocketHero-Pencil": {"wght": 600, "wdth": 110, "ROND": 100, "slnt": -10, "opsz": 80},
    "PocketHero-PencilMedium": {"wght": 550, "wdth": 110, "ROND": 100, "slnt": -10, "opsz": 36},
    "PocketKey-Medium": {"wght": 500, "ROND": 100, "opsz": 28},
}
AXIS_DEFAULTS = {"wght": 400, "opsz": 16, "ROND": 0, "wdth": 100, "slnt": 0}

# Latin, French punctuation, euro, the no-break spaces and the minus sign.
UNICODES = (
    list(range(0x20, 0x7F))
    + list(range(0xA0, 0x100))
    + [0x152, 0x153, 0x178, 0x2BC, 0x2C6, 0x2DC]
    + [0x2009, 0x2011, 0x2013, 0x2014, 0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E]
    + [0x2022, 0x2026, 0x202F, 0x2030, 0x2039, 0x203A, 0x20AC, 0x2212]
)

KEEP_NAME_IDS = {0, 5, 7, 8, 9, 11, 12, 13, 14}


def build_fonts(vf_path: Path, ofl_path: Path) -> list[Path]:
    from fontTools import subset
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer

    FONTS.mkdir(parents=True, exist_ok=True)
    written = []
    for name, axes in FONT_INSTANCES.items():
        family, style = name.split("-")
        location = {**AXIS_DEFAULTS, **axes}
        vf = TTFont(vf_path)
        font = instancer.instantiateVariableFont(vf, location)

        options = subset.Options()
        options.layout_features = ["*"]
        options.name_IDs = ["*"]
        options.name_languages = ["*"]
        options.notdef_outline = True
        options.glyph_names = False
        options.hinting = False
        sub = subset.Subsetter(options)
        sub.populate(unicodes=UNICODES)
        sub.subset(font)

        table = font["name"]
        table.names = [r for r in table.names if r.nameID in KEEP_NAME_IDS]
        full = f"{family} {style}"
        for nid, value in {
            1: family,
            2: "Regular" if style == "Regular" else style,
            3: f"Pocket:{name}:{','.join(f'{k}={v}' for k, v in sorted(location.items()))}",
            4: full,
            6: name,
        }.items():
            table.setName(value, nid, 3, 1, 0x409)
        os2 = font["OS/2"]
        os2.usWeightClass = int(location["wght"])
        if location["slnt"]:
            font["post"].italicAngle = float(location["slnt"])

        # Keep the source font's head.modified so rebuilds are byte-identical.
        font.recalcTimestamp = False
        out = FONTS / f"{name}.ttf"
        font.save(out)
        written.append(out)
    shutil.copyfile(ofl_path, FONTS / "OFL.txt")
    return written


# --------------------------------------------------------------------------
# Rasterising
# --------------------------------------------------------------------------


def rasterize(svg_path: Path, png_path: Path, size: int) -> None:
    png_path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["rsvg-convert", "-w", str(size), "-h", str(size), "-o", str(png_path), str(svg_path)],
        check=True,
    )
    # Strip metadata (dates) so rebuilding without changes gives identical files.
    subprocess.run(["magick", str(png_path), "-strip", f"PNG32:{png_path}"], check=True)


def flatten(png_path: Path) -> None:
    """Remove the alpha channel (opaque icons, e.g. Apple touch)."""
    subprocess.run(
        ["magick", str(png_path), "-background", "white", "-alpha", "remove", "-alpha", "off", "-strip", f"PNG24:{png_path}"],
        check=True,
    )


def fetch_font() -> tuple[Path, Path]:
    CACHE.mkdir(parents=True, exist_ok=True)
    paths = []
    for name, digest in FONT_FILES.items():
        path = CACHE / name
        if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            url = f"{FONT_BASE}/{urllib.request.quote(name)}"
            print(f"  downloading {url}")
            with urllib.request.urlopen(url) as r:
                data = r.read()
            got = hashlib.sha256(data).hexdigest()
            if got != digest:
                sys.exit(f"checksum mismatch for {name}: {got}")
            path.write_bytes(data)
        paths.append(path)
    return paths[0], paths[1]


def ts_module(shape: str, glyph_view: str, glyph: str, wm_view: str, wm: str, splash: dict) -> str:
    return f"""// Generated by scripts/brand/build.py (pnpm brand). Do not edit by hand.
// Spec: docs/design/05-shape-elevation.md (pocket shape) and
// docs/design/07-iconography.md (glyph, wordmark).

/** A single-color vector: render as one path with fill = the color you need. */
export type BrandPath = {{ viewBox: string; d: string }};

/**
 * The pocket shape (Material 3 Expressive Arch turned over), in a 100 unit box:
 * the brand pocket the mark is drawn from. Pockets in the apps (the hero card,
 * pot tiles and avatars, the Add button, empty states) are drawn at their own
 * size with pocketPath; brandPocket(100) gives this same path.
 */
export const POCKET_SHAPE: BrandPath = {{
  viewBox: "0 0 100 100",
  d: "{shape}",
}};

/** The pocket glyph: the shape with the highlighter bar above a seam. */
export const POCKET_GLYPH: BrandPath = {{
  viewBox: "{glyph_view}",
  d: "{glyph}",
}};

/**
 * The "pocket" wordmark, outlined. Encre (primary) on the page, white
 * (pocket.onBrand) on a brand surface (07-iconography § Wordmark, D32).
 * Alt text: "Pocket".
 */
export const WORDMARK: BrandPath = {{
  viewBox: "{wm_view}",
  d: "{wm}",
}};

/**
 * The animated splash's mark, in the static splash's units (rebrand spec
 * § The animated splash). `markBox` is the native splash image's box;
 * `viewBox` grows it evenly so the falling coin and the landing dip fit.
 * `body` (white) is splash-icon.svg, the open pocket; `bar` (Surligneur) is
 * the app icon's bar, which the animated splash draws in.
 */
export const SPLASH_MARK = {json.dumps(splash, indent=2)} as const;
"""


def main() -> None:
    for tool in ("rsvg-convert", "magick"):
        if not shutil.which(tool):
            sys.exit(f"{tool} is required (brew install librsvg imagemagick)")

    print("▶ SVG masters")
    BRAND.mkdir(parents=True, exist_ok=True)
    svgs = build_svgs()

    print("▶ Font")
    vf_path, ofl_path = fetch_font()
    wm_view, wm_d = build_wordmark(vf_path)
    svgs["wordmark.svg"] = svg(wm_view, f'<path fill="currentColor" d="{wm_d}"/>')
    for name, content in svgs.items():
        (BRAND / name).write_text(content)
    print(f"  {len(svgs)} SVGs in {BRAND.relative_to(ROOT)}")

    print("▶ Android font instances")
    for p in build_fonts(vf_path, ofl_path):
        print(f"  {p.relative_to(ROOT)} ({p.stat().st_size // 1024} KB)")

    print("▶ Rasters")
    jobs = [
        # Mobile (Expo resizes these per density).
        ("app-icon.svg", IMAGES / "icon.png", 1024),
        ("app-icon-foreground.svg", IMAGES / "android-icon-foreground.png", 1024),
        ("app-icon-monochrome.svg", IMAGES / "android-icon-monochrome.png", 1024),
        ("splash-icon.svg", IMAGES / "splash-icon.png", 1024),
        ("splash-icon-dark.svg", IMAGES / "splash-icon-dark.png", 1024),
        ("notification-icon.svg", IMAGES / "notification-icon.png", 96),
        ("shortcut-add-foreground.svg", IMAGES / "shortcut-add-foreground.png", 1024),
        ("favicon-light.svg", IMAGES / "favicon.png", 48),
        # Web.
        ("apple-icon.svg", WEB_APP / "apple-icon.png", 180),
    ]
    for src, dst, size in jobs:
        rasterize(BRAND / src, dst, size)
    flatten(WEB_APP / "apple-icon.png")

    with tempfile.TemporaryDirectory() as tmp:
        sizes = []
        for s in (16, 32, 48):
            p = Path(tmp) / f"{s}.png"
            # Tab sizes use the pixel-grid drawing; 48 px has room for the full mark.
            rasterize(BRAND / ("favicon-small.svg" if s < 48 else "favicon-light.svg"), p, s)
            sizes.append(str(p))
        subprocess.run(["magick", *sizes, str(WEB_APP / "favicon.ico")], check=True)
    shutil.copyfile(BRAND / "favicon.svg", WEB_APP / "icon.svg")
    for _, dst, _ in jobs:
        print(f"  {dst.relative_to(ROOT)}")
    print(f"  {(WEB_APP / 'favicon.ico').relative_to(ROOT)}, {(WEB_APP / 'icon.svg').relative_to(ROOT)}")

    print("▶ Shared paths")
    mark = Mark()
    gx, gy, gs = square_box(mark.bbox(), 0)
    SHARED_BRAND_TS.write_text(
        ts_module(
            Pocket(0, 0, 100).path(),
            f"{n(gx)} {n(gy)} {n(gs)} {n(gs)}",
            mark.glyph(),
            wm_view,
            wm_d,
            splash_mark(mark),
        )
    )
    print(f"  {SHARED_BRAND_TS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()

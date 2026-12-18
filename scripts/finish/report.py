#!/usr/bin/env python3
"""The finish round's findings table and offline gallery.

  python3 scripts/finish/report.py <before-dir> <after-dir> <status.json>

Reads the critics' tables (`<before-dir>/findings-*.md`), the status of each
finding (`status.json`: {"FA-01": {"status": "fixed", "lane": "…",
"cause": "…", "note": "…"}}), the before crops (`<before-dir>/crops/<ID>*`)
and the after crops (`<after-dir>/crops/<ID>*`). Writes, under AUDIT/finish/:
`findings.md`, `gallery.html` and `crops/{before,after}/*.jpg` (640 px wide
at most, so the gallery opens offline and stays small).
"""

import html
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "AUDIT" / "finish"
before_dir, after_dir, status_file = map(Path, sys.argv[1:4])
status = json.loads(status_file.read_text())


def rows(path: Path):
    head = None
    for line in path.read_text().splitlines():
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if cells and cells[0] == "ID":
            head = cells
            continue
        if head and re.fullmatch(r"F[A-Z]-\d+", cells[0] or ""):
            yield dict(zip(head, cells))


def jpg(src: Path, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_mtime >= src.stat().st_mtime:
        return
    subprocess.run(
        ["magick", str(src), "-resize", "640x>", "-quality", "72", str(dest)],
        check=True,
    )


def crops(folder: Path, fid: str, kind: str):
    found = sorted(folder.glob(f"{fid}-*.png")) + sorted(folder.glob(f"{fid}.png"))
    out = []
    for src in found:
        dest = OUT / "crops" / kind / (src.stem + ".jpg")
        jpg(src, dest)
        out.append(dest.relative_to(OUT).as_posix())
    return out


GROUPS = [
    ("g1-home", "Home and Add"),
    ("g2-comptes", "Comptes"),
    ("g3-plan", "Plan and Abonnements"),
    ("g4-activite-avenir", "Activité and À venir"),
    ("g5-other", "Rapports, Clôture, Point, Réglages, setup, sign-in"),
    ("wording", "Words"),
    ("verify", "Verify look (a fresh critic on the fixed main screens)"),
    ("verify2", "Second verify look (a second fresh critic on the main screens)"),
    ("verify3", "Third verify look (a third fresh critic on the main screens)"),
    ("verify4", "Fourth verify look (a fourth fresh critic on the main screens)"),
    ("verify5", "Closing look (a fifth fresh critic on the main screens)"),
]

# The owner's three examples, first in the gallery: (title, what was wrong and
# what changed, the crops that show it). `owner-*` crops are cut by hand.
OWNER = [
    (
        "1. Activité's bar looked strange and unfinished",
        "A stub after the “…” tile, a broken outline and uneven gaps. The bar now follows its lock (FA-01 to FA-04, D16.1).",
        ["FA-02-web-390", "FA-01-web", "FA-04-web-stress", "FA-01-android", "FA-04-android-stress"],
    ),
    (
        "2. Square corners where everything around is rounded",
        "An open loan's focus box, and sharp legend and chart parts. Each now has the kit's radius (FC-01, FA-07, FA-20, FO-15; D16.3, D16.9).",
        ["FC-01", "FC-01-desktop", "FA-20-legend", "FO-15"],
    ),
    (
        "3. Icons touched the pocket's bottom edge",
        "A pot's icon sat 4 px above the curve, 9 px on its own page. It now has 12 and 16 (D16.32). The blue pocket also keeps its room when its dots are hidden (D16.2).",
        ["owner-3-pots-web", "owner-3-pots-android", "owner-3-pot-page-web", "owner-3-pot-page-android"],
    ),
]


def owner_crops(name: str, kind: str, folder: Path):
    src = folder / "crops" / f"{name}.png"
    if not src.exists():
        raise SystemExit(f"missing {kind} crop: {src}")
    dest = OUT / "crops" / kind / f"{name}.jpg"
    jpg(src, dest)
    return dest.relative_to(OUT).as_posix()


findings = []
for slug, title in GROUPS:
    late = slug.startswith("verify")
    table = (after_dir if late else before_dir) / f"findings-{slug}.md"
    shots = (
        after_dir / {
            "verify": "critic-crops",
            "verify2": "critic2-crops",
            "verify3": "critic3-crops",
            "verify4": "critic4-crops",
            "verify5": "critic5-crops",
        }[slug]
        if late
        else before_dir / "crops"
    )
    for r in rows(table):
        fid = r["ID"]
        s = status.get(fid, {"status": "open"})
        findings.append(
            {
                "id": fid,
                "group": title,
                "platform": r.get("Platform", ""),
                "where": r.get("Screen") or r.get("File:line", ""),
                "element": r.get("Element") or r.get("Text now", ""),
                "what": r.get("What a user sees") or r.get("Problem", ""),
                "severity": r.get("Severity") or r.get("Severity (major/minor/polish)", ""),
                "before": crops(shots, fid, "before"),
                "after": crops(after_dir / "crops", fid, "after"),
                **s,
            }
        )


def short(text: str, n: int = 180) -> str:
    text = re.sub(r"\s+", " ", text)
    return text if len(text) <= n else text[: n - 1].rstrip() + "…"


md = [
    "# Finish round: findings",
    "",
    "One row per finding of the look (`AUDIT/finish/matrix.md`). _Cause_ names",
    "the shared root cause or decision (D16.n in `AUDIT/decisions.md`). Crops",
    "are in `crops/before/` and `crops/after/`; `gallery.html` shows them side",
    "by side.",
    "",
]
counts: dict[str, int] = {}
for f in findings:
    counts[f["status"]] = counts.get(f["status"], 0) + 1
md.append("Totals: " + ", ".join(f"{v} {k}" for k, v in sorted(counts.items())) + ".")
for _, title in GROUPS:
    group = [f for f in findings if f["group"] == title]
    if not group:
        continue
    md += ["", f"## {title}", "", "| ID | Platform | Where | What a user saw | Severity | Cause | Status | Lane / note | Crops |", "|---|---|---|---|---|---|---|---|---|"]
    for f in group:
        links = " ".join(
            f"[{k}]({p})" for k, ps in (("before", f["before"]), ("after", f["after"])) for p in ps[:1]
        )
        md.append(
            "| "
            + " | ".join(
                x.replace("|", "\\|")
                for x in [
                    f["id"],
                    f["platform"],
                    short(f["where"], 60),
                    short(f["what"]),
                    f["severity"],
                    f.get("cause", ""),
                    f["status"],
                    short(" ".join(x for x in [f.get("lane", ""), f.get("note", "")] if x), 160),
                    links,
                ]
            )
            + " |"
        )
(OUT / "findings.md").write_text("\n".join(md) + "\n")
subprocess.run(["npx", "biome", "format", "--write", str(OUT / "findings.md")], cwd=ROOT, check=False, capture_output=True)

CSS = """
body{font:15px/1.45 system-ui,sans-serif;margin:0;background:#f4f1ea;color:#1d1b17}
header{padding:24px 32px;background:#1d1b17;color:#f4f1ea}
nav a{color:inherit;margin-right:16px}
section{padding:8px 32px 24px}
h2{margin:24px 0 8px}
article{background:#fff;border-radius:16px;padding:16px;margin:12px 0;box-shadow:0 1px 2px #0002}
article h3{margin:0 0 4px;font-size:16px}
.meta{color:#666;font-size:13px;margin-bottom:8px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.pair figure{margin:0}
.pair img{max-width:100%;border-radius:8px;border:1px solid #ddd}
figcaption{font-size:12px;color:#666}
.st{display:inline-block;padding:1px 8px;border-radius:99px;font-size:12px;background:#eee}
.st.fixed{background:#d8ecd9}.st.deferred,.st.left{background:#f6e3c6}
"""
out = [
    "<!doctype html><html lang=en><meta charset=utf-8>",
    "<title>Pocket finish round: before and after</title>",
    f"<style>{CSS}</style>",
    "<header><h1>Pocket finish round: before and after</h1><nav>",
]
out.append('<a href="#owner">The owner\'s three examples</a>')
out += [f'<a href="#g{i}">{html.escape(t)}</a>' for i, (_, t) in enumerate(GROUPS)]
out.append("</nav></header>")
out.append('<section id="owner"><h2>The owner\'s three examples</h2>')
for title, text, names in OWNER:
    out.append(f"<article><h3>{html.escape(title)}</h3><p>{html.escape(text)}</p>")
    for name in names:
        out.append('<div class="pair">')
        for kind, folder in (("before", before_dir), ("after", after_dir)):
            out.append(f'<figure><img loading=lazy src="{owner_crops(name, kind, folder)}"><figcaption>{kind}</figcaption></figure>')
        out.append("</div>")
    out.append("</article>")
out.append("</section>")
for i, (_, title) in enumerate(GROUPS):
    out.append(f'<section id="g{i}"><h2>{html.escape(title)}</h2>')
    for f in (f for f in findings if f["group"] == title):
        out.append("<article>")
        out.append(
            f'<h3>{f["id"]} · {html.escape(short(f["element"], 90))} '
            f'<span class="st {f["status"].split()[0]}">{html.escape(f["status"])}</span></h3>'
        )
        out.append(
            f'<div class="meta">{html.escape(f["platform"])} · {html.escape(short(f["where"], 90))}'
            f' · {html.escape(f.get("cause", ""))}</div>'
        )
        out.append(f"<p>{html.escape(short(f['what'], 400))}</p>")
        if f.get("note"):
            out.append(f"<p><b>Done:</b> {html.escape(f['note'])}</p>")
        out.append('<div class="pair"><div>')
        out += [f'<figure><img loading=lazy src="{p}"><figcaption>before</figcaption></figure>' for p in f["before"]]
        out.append("</div><div>")
        out += [f'<figure><img loading=lazy src="{p}"><figcaption>after</figcaption></figure>' for p in f["after"]]
        out.append("</div></div></article>")
    out.append("</section>")
(OUT / "gallery.html").write_text("\n".join(out) + "\n")
print(f"{len(findings)} findings; " + ", ".join(f"{v} {k}" for k, v in sorted(counts.items())))

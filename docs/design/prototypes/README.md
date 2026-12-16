# Prototypes

Screens are redesigned as clickable prototypes first, then built. A prototype shows the look and the behaviour the owner approved; the docs in this folder's parent say the rules. When the two disagree, the docs win, because they also cover what the prototype never showed.

Nothing here ships: no app may import from this folder, and Biome doesn't check it.

| Prototype | Screen | Status |
| --- | --- | --- |
| [home/](home/) | Accueil | Locked by the owner on 16 December 2026. Built from [the Home redesign spec](../../superpowers/specs/2026-12-16-home-redesign-design.md) |

## Run one

```bash
sh docs/design/prototypes/home/build.sh
```

```bash
python3 -m http.server 8931 --bind 127.0.0.1 -d docs/design/prototypes/home/out
```

Then open `http://localhost:8931`. The page loads its two fonts from Google, so it needs a connection.

The checks drive Chrome through the repo's Playwright, with the page served on port 8931. Run them from a scratch folder, since they write their screenshots where they run:

| Check | What it plays |
| --- | --- |
| `checks/behaviour.mjs` | Hold and hover on +, the arithmetic, the slips, opening a line, widths from 320 to 1440 px |
| `checks/pager.mjs` | Swipe, dots, arrow keys and mouse drag between the pocket's two pages |
| `checks/touch-zones.mjs` | What each point of the pocket opens |
| `checks/shots.mjs` | Screenshots of every state (`d` for dark) |

Known limits of the Home prototype: Chrome only, example figures, line history from July to October partly invented, and no loading, offline or large-text state.

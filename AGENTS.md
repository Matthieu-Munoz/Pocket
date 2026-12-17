# Pocket project instructions

Read [CLAUDE.md](CLAUDE.md) for shared conventions, local verification and phase ownership. Run `graphify query "<question>"` before any search or source exploration. Include that rule in every exploring agent prompt. Use graph locations to target reads. Read the applicable [web](apps/web/AGENTS.md) or [mobile](apps/mobile/AGENTS.md) instructions before app work.

## Locked screen designs

Before planning, building or reviewing a screen, read [docs/design/prototypes](docs/design/prototypes/README.md). It holds the owner's rules for every screen and the clickable prototypes they locked: Home, Comptes, Plan, Activité, À venir, Rapports, Clôture, Point de la semaine and Abonnements. Open `index.html` in a browser, or view the images in `shots/`. Build a locked screen as it is.

## Mandatory motion workflow

Every Pocket web or Android UI plan, change and review must use [pocket-motion](.agents/skills/pocket-motion/SKILL.md) before editing. Find approved interaction IDs with `pnpm motion:find` and inspect the [offline library](docs/design/motion-library.html). Include native and intentionally still cases. Reuse approved treatments. Missing or changed decisions require [pocket-motion-authoring](.agents/skills/pocket-motion-authoring/SKILL.md) and catalogue updates before implementation. Preserve resting UI, workflows, motion budgets and accessibility.

Follow the [evidence protocol](docs/design/motion/references/review.md). Run `pnpm motion:impact --base <base>`, record affected UI files, then `pnpm motion:check` and `pnpm motion:test`. Report IDs, decisions, platform results and open evidence. Only approved designs can enter production. Use local verification only.

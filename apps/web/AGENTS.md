<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Pocket motion requirement

For every Pocket UI task or review, follow [pocket-motion](../../.agents/skills/pocket-motion/SKILL.md) before edits and [pocket-motion-authoring](../../.agents/skills/pocket-motion-authoring/SKILL.md) for missing or changed interactions. Run `graphify query` before source exploration. Identify approved IDs, inspect the offline previews and check both platform owners, including native or still cases. Preserve resting UI, outcomes, reduced motion and accessibility.

Follow the [review protocol](../../docs/design/motion/references/review.md). Run `pnpm motion:impact --base <base>`, record affected files, then `pnpm motion:check` and `pnpm motion:test`. Include a Motion report with IDs, decisions, checks, visual and device evidence and outstanding gaps. Treat missing decisions, unapproved designs or unsupported verification claims as important findings. For a lane outside UI scope report “No Pocket UI changes”.

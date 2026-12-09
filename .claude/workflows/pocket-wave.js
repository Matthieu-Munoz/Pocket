export const meta = {
  name: 'pocket-wave',
  description: 'Run one wave of a Pocket phase plan: each lane implemented in its own worktree, reviewed, fixed, then reported',
  whenToUse: 'Executing a wave of lanes from docs/superpowers/plans/ once the phase plan is written and lane.sh exists. Args: {phase, plan, repo, lanes:[{name, tasks, note?}], fixRounds?}',
  phases: [
    { title: 'Implement', detail: 'one pocket-lane agent per lane, in an isolated worktree with the env of .claude/worktrees/<lane>' },
    { title: 'Review', detail: 'a fresh pocket-reviewer per lane' },
    { title: 'Fix', detail: 'the lane fixes important findings, then a new review' },
  ],
}

// args: {
//   phase: 1,
//   plan: 'docs/superpowers/plans/2026-12-08-phase-1-foundations.md',
//   repo: '/Volumes/SSD/Matthieu Perso/Pocket',
//   lanes: [{ name: 'engine-schedule', tasks: 'Task 1', note: 'optional extra context' }],
//   fixRounds: 1,
// }
//
// Every lane agent runs with isolation: 'worktree', in a fresh worktree of its own: the desktop app
// refuses writes into another session's worktree, so an agent started at the repo root can't work in
// .claude/worktrees/<lane>. Before the wave, the orchestrator creates each lane with
// `scripts/swarm/lane.sh new <phase> <lane>`; that worktree holds the lane's branch pN/<lane> and its
// env (database, web port). The agent moves its own worktree onto phase-N, merges the branch it
// continues from, copies the lane's env, and reports the branch it committed on. A fix round merges
// that branch into another fresh worktree. The orchestrator merges the last reported branch.
const A = args || {}
if (!A.phase && A.phase !== 0) throw new Error('args.phase is required')
if (!A.plan || !A.repo || !Array.isArray(A.lanes) || A.lanes.length === 0) {
  throw new Error('args needs plan, repo and a non-empty lanes array')
}
const FIX_ROUNDS = typeof A.fixRounds === 'number' ? A.fixRounds : 1
const base = `phase-${A.phase}`

const LANE_REPORT = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['done', 'partial', 'blocked'] },
    branch: { type: 'string' },
    worktree: { type: 'string' },
    commit: { type: 'string' },
    summary: { type: 'string' },
    checks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          command: { type: 'string' },
          passed: { type: 'boolean' },
          output: { type: 'string' },
        },
        required: ['command', 'passed', 'output'],
      },
    },
    screenshots: { type: 'array', items: { type: 'string' } },
    contractRequests: { type: 'array', items: { type: 'string' } },
    questions: { type: 'array', items: { type: 'string' } },
  },
  required: ['status', 'branch', 'worktree', 'commit', 'summary', 'checks', 'contractRequests', 'questions'],
}

const REVIEW = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['important', 'nit'] },
          file: { type: 'string' },
          line: { type: 'number' },
          problem: { type: 'string' },
          failingInput: { type: 'string' },
        },
        required: ['severity', 'file', 'problem', 'failingInput'],
      },
    },
    checksPassed: { type: 'boolean' },
    // One entry per failing check: the command and the lines that failed. Empty when checksPassed.
    failedChecks: { type: 'array', items: { type: 'string' } },
    summary: { type: 'string' },
  },
  required: ['findings', 'checksPassed', 'failedChecks', 'summary'],
}

const laneDir = (lane) => `${A.repo}/.claude/worktrees/${lane.name}`
const laneBranch = (lane) => `p${A.phase}/${lane.name}`

// The set-up of step 4 in pocket-lane.md, with this lane's paths and the branch to continue from.
const setup = (lane, startRef) => `Where you work (pocket-lane.md, step 4): your working directory is a fresh git worktree made for you. It is yours; work only there. Set it up first:
1. WT="$(pwd)"; git -C "$WT" reset --keep ${base} && git -C "$WT" merge --no-edit ${startRef}   (isolated worktrees are cut from main, so move onto ${base} first)
2. L="${laneDir(lane)}"; cp "$L/.env" "$WT/.env"; cp "$L/apps/web/.env.local" "$WT/apps/web/.env.local"; cp "$L/apps/mobile/.env" "$WT/apps/mobile/.env"   (the lane's database and web port; reading from $L is fine)
3. [ -e "$WT/graphify-out" ] || ln -s "${A.repo}/graphify-out" "$WT/graphify-out"
4. cd "$WT" && pnpm install --frozen-lockfile
If "${laneDir(lane)}" does not exist, report blocked: the orchestrator creates it with scripts/swarm/lane.sh new ${A.phase} ${lane.name}. Never write into it or into the main checkout "${A.repo}": the desktop app refuses writes into another session's worktree, and that refusal is not to be worked around. Commit on the branch your worktree is on (git branch --show-current); report that branch as branch and "$WT" as worktree.`

const implementPrompt = (lane) => `You are the lane agent for lane "${lane.name}" of Pocket phase ${A.phase}.
Repo: "${A.repo}" (quote it: the path has a space).
Plan: ${A.plan}. Your lane is: ${lane.tasks}.
${setup(lane, laneBranch(lane))}
${lane.note ? `Orchestrator note: ${lane.note}\n` : ''}Read "${A.repo}/.claude/agents/pocket-lane.md" (skip its front matter) and follow it as your instructions. Implement every step of your tasks test first, commit on your branch, then return your report.`

const reviewPrompt = (lane, report) => `Review lane "${lane.name}" of Pocket phase ${A.phase}.
Worktree: "${report && report.worktree ? report.worktree : laneDir(lane)}", branch ${report && report.branch ? report.branch : laneBranch(lane)}, base branch ${base}.
Plan: ${A.plan}, tasks: ${lane.tasks}.
The lane reported: ${report ? report.summary : '(no report: the lane agent failed)'}
Contract change requests it raised: ${report && report.contractRequests.length ? report.contractRequests.join(' | ') : 'none'}.
${lane.note ? `Orchestrator note given to the lane (its decisions win over the plan sections they name): ${lane.note}\n` : ''}Read "${A.repo}/.claude/agents/pocket-reviewer.md" (skip its front matter) and follow it as your instructions: you do not edit files. Return the findings.`

const fixPrompt = (lane, review, last) => {
  const important = review.findings.filter((f) => f.severity === 'important')
  const failed = review.checksPassed
    ? []
    : review.failedChecks && review.failedChecks.length
      ? review.failedChecks
      : [`the reviewer reported failing checks without details: ${review.summary}`]
  return `You are the lane agent for lane "${lane.name}" of Pocket phase ${A.phase}, back for a fix round. Your instructions are in "${A.repo}/.claude/agents/pocket-lane.md".
Plan: ${A.plan}, tasks: ${lane.tasks}.
${setup(lane, last && last.branch ? last.branch : laneBranch(lane))}
${lane.note ? `Orchestrator note: ${lane.note}\n` : ''}${
  important.length
    ? `A reviewer found these must-fix problems:
${important.map((f, i) => `${i + 1}. ${f.file}${f.line ? `:${f.line}` : ''}: ${f.problem} (breaks on: ${f.failingInput})`).join('\n')}
For each: add a test that reproduces it, see it fail, fix, see it pass. If you disagree with a finding, say why in your report instead of changing code.`
    : 'The reviewer found no must-fix problem in the code.'
}
${
  failed.length
    ? `These checks failed when the reviewer ran them in the lane's worktree:
${failed.map((c, i) => `${i + 1}. ${c}`).join('\n')}
Make each pass (run it yourself and read the real output).`
    : ''
}
Commit, re-run lint, typecheck and your tests, and return your report.`
}

const results = await pipeline(
  A.lanes,
  (lane) =>
    agent(implementPrompt(lane), {
      label: `implement:${lane.name}`,
      phase: 'Implement',
      schema: LANE_REPORT,
      isolation: 'worktree',
    }),
  async (report, lane) => {
    let review = await agent(reviewPrompt(lane, report), {
      label: `review:${lane.name}`,
      phase: 'Review',
      schema: REVIEW,
    })
    let last = report
    let rounds = 0
    while (
      review &&
      rounds < FIX_ROUNDS &&
      (review.findings.some((f) => f.severity === 'important') || !review.checksPassed)
    ) {
      rounds++
      const fixed = await agent(fixPrompt(lane, review, last), {
        label: `fix:${lane.name}#${rounds}`,
        phase: 'Fix',
        schema: LANE_REPORT,
        isolation: 'worktree',
      })
      if (fixed) last = fixed
      review = await agent(reviewPrompt(lane, last), {
        label: `re-review:${lane.name}#${rounds}`,
        phase: 'Fix',
        schema: REVIEW,
      })
    }
    const openImportant = review ? review.findings.filter((f) => f.severity === 'important') : []
    if (openImportant.length) log(`${lane.name}: ${openImportant.length} important finding(s) still open after ${rounds} fix round(s)`)
    return {
      lane: lane.name,
      // The branch to merge into phase-N: the last one the lane reported (not pN/<lane>).
      branch: last ? last.branch : null,
      report: last,
      review,
      fixRounds: rounds,
      readyToMerge: Boolean(last && last.status === 'done' && review && review.checksPassed && openImportant.length === 0),
    }
  },
)

const out = results.map((r, i) => r || { lane: A.lanes[i].name, branch: null, readyToMerge: false, report: null, review: null, fixRounds: 0 })
log(`${out.filter((r) => r.readyToMerge).length}/${out.length} lanes ready to merge into ${base}`)
return out

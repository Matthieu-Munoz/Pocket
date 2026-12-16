export const meta = {
  name: 'pocket-wave',
  description: 'Run one wave of a Pocket phase plan: each lane implemented in its own worktree, reviewed, fixed, then reported',
  whenToUse: 'Executing a wave of lanes from docs/superpowers/plans/ once the phase plan is written and lane.sh exists. Args: {phase, plan, repo, lanes:[{name, tasks, note?, from?}], fixRounds?, models?, efforts?}',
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
//   lanes: [{ name: 'engine-schedule', tasks: 'Task 1', note: 'optional extra context',
//             from: 'optional branch to continue from, in place of pN/<lane> (e.g. a stopped wave's)' }],
//   fixRounds: 1,
//   models: { implement, review, fix, rereview },   // optional model per role; omitted = the session's model
//   efforts: { implement, review, fix, rereview },  // optional effort per role; omitted = the session's effort
// }
//
// Token economy (measured with scripts/swarm/wave-cost.py): every agent turn re-sends the agent's whole
// context, so a wave costs roughly (base context + what was read) x turns. Hence:
// - agents run as their typed definitions (agentType pocket-lane / pocket-reviewer): the definition is the
//   system prompt and its `tools:` list bounds what loads. The generic workflow subagent started every
//   agent at ~61k tokens of tool schemas, skill and MCP listings; a typed agent starts at ~8k.
// - set-up is one call (scripts/swarm/enter.sh) and checks print one line each (scripts/swarm/check.sh).
// - no review is spent on a lane that produced nothing (no report, or blocked).
// - a re-review gets the previous findings and the commit they were made on, and still reviews the whole lane.
// - the result drops the checks' raw output: the orchestrator reads it once per wave and carries it after.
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
// A phase number (6: phase-6, p6/<lane>) or a named round ('audit': audit-round, audit/<lane>).
const NAMED = typeof A.phase === 'string' && /^[a-z][a-z-]*$/.test(A.phase)
// The round 'lf' is local-first's: base local-first, lane branches lf/<lane>.
const base = A.phase === 'lf' ? 'local-first' : NAMED ? `${A.phase}-round` : `phase-${A.phase}`
const MODELS = A.models || {}
const EFFORTS = A.efforts || {}
// Optional per-role model and effort; nothing set means the agent inherits the session's.
const tune = (role) => ({
  ...(MODELS[role] ? { model: MODELS[role] } : {}),
  ...(EFFORTS[role] ? { effort: EFFORTS[role] } : {}),
})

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
    motion: { type: 'string', description: 'Interaction IDs, decisions, checks, evidence and gaps, or No Pocket UI changes' },
    screenshots: { type: 'array', items: { type: 'string' } },
    contractRequests: { type: 'array', items: { type: 'string' } },
    questions: { type: 'array', items: { type: 'string' } },
  },
  required: ['status', 'branch', 'worktree', 'commit', 'summary', 'checks', 'motion', 'contractRequests', 'questions'],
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
const laneBranch = (lane) => (NAMED ? `${A.phase}/${lane.name}` : `p${A.phase}/${lane.name}`)

// Set-up (pocket-lane.md, step 4), one call. Run by the main checkout's path: the agent's worktree
// starts on main and may not have the script yet.
const setup = (lane, startRef) => `Set-up, as your first command, from your working directory (a fresh git worktree made for you; work only there):
bash "${A.repo}/scripts/swarm/enter.sh" ${A.phase} ${lane.name} ${startRef}
Commit on the branch it prints, and report that branch as branch and your working directory as worktree. Checks: bash "${A.repo}/scripts/swarm/check.sh" [packages], from your worktree.`

const implementPrompt = (lane) => `Lane "${lane.name}" of Pocket phase ${A.phase}.
Repo: "${A.repo}" (quote it: the path has a space).
Plan: ${A.plan}. Your lane is: ${lane.tasks}.
${setup(lane, lane.from || laneBranch(lane))}
${lane.from ? `You continue a lane that an earlier run started: its commits are on ${lane.from}, which set-up merges. Check what is done before you build (git log ${base}..HEAD, and any wip: commit), then do what is left of your tasks.\n` : ''}${lane.note ? `Orchestrator note: ${lane.note}\n` : ''}Implement every step of your tasks test first, commit on your branch, then return your report.`

const reviewPrompt = (lane, report, previous) => `Review lane "${lane.name}" of Pocket phase ${A.phase}.
Repo: "${A.repo}" (quote it). Worktree: "${report.worktree || laneDir(lane)}", branch ${report.branch || laneBranch(lane)}, base branch ${base}, head ${report.commit}.
Plan: ${A.plan}, tasks: ${lane.tasks}.
Checks: cd "${report.worktree || laneDir(lane)}" && bash "${A.repo}/scripts/swarm/check.sh" [packages].
The lane reported (${report.status}): ${report.summary}
Motion report: ${report.motion}. Check the affected IDs and evidence independently against ${base}.
Contract change requests it raised: ${report.contractRequests && report.contractRequests.length ? report.contractRequests.join(' | ') : 'none'}.
${lane.note ? `Orchestrator note given to the lane (its decisions win over the plan sections they name): ${lane.note}\n` : ''}${
  previous
    ? `This is a re-review (pocket-reviewer.md § Re-review). The previous review saw commit ${previous.commit}${previous.checksPassed ? '' : ' and its checks failed'}. Its findings:
${previous.findings.length ? previous.findings.map((f, i) => `${i + 1}. [${f.severity}] ${f.file}${f.line ? `:${f.line}` : ''}: ${f.problem}`).join('\n') : '(none)'}
`
    : ''
}You do not edit files. Return the findings.`

const fixPrompt = (lane, review, last) => {
  const important = review.findings.filter((f) => f.severity === 'important')
  const failed = review.checksPassed
    ? []
    : review.failedChecks && review.failedChecks.length
      ? review.failedChecks
      : [`the reviewer reported failing checks without details: ${review.summary}`]
  return `Lane "${lane.name}" of Pocket phase ${A.phase}, back for a fix round.
Repo: "${A.repo}" (quote it: the path has a space).
Plan: ${A.plan}, tasks: ${lane.tasks}. The lane was built in an earlier run (its commits are on the branch set-up merges). Read only what the findings below need (the files they name, the plan and spec sections behind them), not the whole orientation of "Before writing code".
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
Commit, run check.sh, and return your report.`
}

// What the orchestrator needs from a report: the checks' pass/fail, not their raw output.
const compact = (r) => (r ? { ...r, checks: (r.checks || []).map((c) => ({ command: c.command, passed: c.passed })) } : r)

const results = await pipeline(
  A.lanes,
  (lane) =>
    agent(implementPrompt(lane), {
      label: `implement:${lane.name}`,
      phase: 'Implement',
      schema: LANE_REPORT,
      isolation: 'worktree',
      agentType: 'pocket-lane',
      ...tune('implement'),
    }),
  async (report, lane) => {
    // Nothing to review: the agent died, or set-up said the lane can't start. The orchestrator handles it.
    if (!report || report.status === 'blocked') {
      log(`${lane.name}: ${report ? `blocked: ${report.summary.slice(0, 200)}` : 'the lane agent returned no report'}; no review`)
      return { lane: lane.name, branch: report ? report.branch : null, report: compact(report), review: null, fixRounds: 0, readyToMerge: false }
    }
    let review = await agent(reviewPrompt(lane, report, null), {
      label: `review:${lane.name}`,
      phase: 'Review',
      schema: REVIEW,
      agentType: 'pocket-reviewer',
      ...tune('review'),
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
        agentType: 'pocket-lane',
        ...tune('fix'),
      })
      const previous = { ...review, commit: last.commit }
      if (fixed) last = fixed
      review = await agent(reviewPrompt(lane, last, previous), {
        label: `re-review:${lane.name}#${rounds}`,
        phase: 'Fix',
        schema: REVIEW,
        agentType: 'pocket-reviewer',
        ...tune('rereview'),
      })
    }
    const openImportant = review ? review.findings.filter((f) => f.severity === 'important') : []
    if (openImportant.length) log(`${lane.name}: ${openImportant.length} important finding(s) still open after ${rounds} fix round(s)`)
    return {
      lane: lane.name,
      // The branch to merge into phase-N: the last one the lane reported (not pN/<lane>).
      branch: last ? last.branch : null,
      report: compact(last),
      review,
      fixRounds: rounds,
      readyToMerge: Boolean(last && last.status === 'done' && review && review.checksPassed && openImportant.length === 0),
    }
  },
)

const out = results.map((r, i) => r || { lane: A.lanes[i].name, branch: null, readyToMerge: false, report: null, review: null, fixRounds: 0 })
log(`${out.filter((r) => r.readyToMerge).length}/${out.length} lanes ready to merge into ${base}`)
return out

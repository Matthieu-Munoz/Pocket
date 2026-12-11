#!/usr/bin/env python3
"""Token cost of pocket-wave runs, read from Claude Code's local transcripts.

  scripts/swarm/wave-cost.py                 the latest workflow run
  scripts/swarm/wave-cost.py wf_d4526c79-97a one run (several ids allowed)
  scripts/swarm/wave-cost.py --all           every run, one line each, then the totals
  scripts/swarm/wave-cost.py --detail ...    adds where each run's context went (tool results)
  scripts/swarm/wave-cost.py --sessions      the orchestrating sessions (phase sessions) too

Why the numbers look the way they do: every turn re-sends the agent's whole context,
so the bill is mostly cache reads = (base context + everything read so far) x turns.
"weighted" puts the four token kinds on one scale with API price ratios
(input 1, cache write 1.25, cache read 0.1, output 5), in input-token equivalents.
Subscription quota is not published per token kind; the ratios show where it goes.
"""
import argparse, collections, glob, json, os, re, subprocess, sys

W = {'input': 1.0, 'cache_write': 1.25, 'cache_read': 0.1, 'output': 5.0}
CHARS_PER_TOKEN = 3.6


def project_dir():
    common = subprocess.run(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'],
                            capture_output=True, text=True, check=True).stdout.strip()
    root = os.path.dirname(common)
    d = os.path.expanduser('~/.claude/projects/' + re.sub(r'[^A-Za-z0-9]', '-', root))
    if not os.path.isdir(d):
        sys.exit(f'wave-cost: no transcripts at {d}')
    return d


def weighted(c):
    return sum(c[k] * w for k, w in W.items())


def m(x):
    return f'{x / 1e6:6.2f}M'


def classify(name, inp):
    if name == 'Bash':
        c = inp.get('command', '')
        for pat, cat in [
            (r'check\.sh', 'checks (check.sh)'), (r'enter\.sh|pnpm install', 'set-up'),
            (r'\bpnpm (-w )?(run )?lint|biome', 'lint'), (r'typecheck|\btsc\b', 'typecheck'),
            (r'vitest|pnpm .*\btest\b|playwright test', 'tests'), (r'graphify', 'graphify'),
            (r'git (-C \S+ )?diff', 'git diff'), (r'\bgit\b', 'git other'),
            (r'(cat|sed -n|head|tail|nl)\b.*\.md', 'read docs (bash)'),
            (r'\b(cat|sed -n|head|tail|nl)\b', 'read code (bash)'), (r'\b(grep|rg|find|ls)\b', 'search'),
        ]:
            if re.search(pat, c):
                return cat
        return 'bash other'
    if name == 'Read':
        p = inp.get('file_path') or ''
        if p.endswith('.png') or p.endswith('.jpg'):
            return 'screenshots'
        return 'read docs' if p.endswith('.md') else 'read code'
    return name


def text_of(content):
    if isinstance(content, str):
        return content
    out = []
    for b in content or []:
        if isinstance(b, dict):
            out.append(b.get('text', '') if b.get('type') == 'text' else ('x' * 6000 if b.get('type') == 'image' else ''))
    return ''.join(out)


def analyse(path, detail=False):
    turns, uses, results = collections.OrderedDict(), {}, []
    for line in open(path):
        r = json.loads(line)
        if r.get('type') == 'assistant':
            msg = r['message']
            t = turns.setdefault(msg.get('id'), msg.get('usage') or {})
            for b in msg.get('content') or []:
                if b.get('type') == 'tool_use':
                    uses[b['id']] = (len(turns) - 1, b['name'], b.get('input') or {})
        elif detail and r.get('type') == 'user' and isinstance(r['message'].get('content'), list):
            for b in r['message']['content']:
                if isinstance(b, dict) and b.get('type') == 'tool_result' and b.get('tool_use_id') in uses:
                    i, name, inp = uses[b['tool_use_id']]
                    results.append((i, classify(name, inp), len(text_of(b.get('content'))) / CHARS_PER_TOKEN))
    cats = collections.defaultdict(collections.Counter)
    for i, cat, tok in results:  # a result is re-read by every turn after the one that asked for it
        cats[cat]['tokens'] += tok
        cats[cat]['carry'] += tok * max(len(turns) - 1 - i, 0)
    c, ctx = collections.Counter(), []
    for u in turns.values():
        c['input'] += u.get('input_tokens', 0)
        c['cache_write'] += u.get('cache_creation_input_tokens', 0)
        c['cache_read'] += u.get('cache_read_input_tokens', 0)
        c['output'] += u.get('output_tokens', 0)
        ctx.append(u.get('input_tokens', 0) + u.get('cache_creation_input_tokens', 0) + u.get('cache_read_input_tokens', 0))
    return {'turns': len(turns), 'tok': c, 'base': ctx[0] if ctx else 0, 'peak': max(ctx, default=0),
            'tools': len(uses), 'cats': cats}


def runs_in(d):
    runs = []
    for f in glob.glob(f'{d}/*/workflows/wf_*.json'):
        try:
            j = json.load(open(f))
        except Exception:
            continue
        runs.append({'id': j.get('runId'), 'name': j.get('workflowName'), 'status': j.get('status'),
                     'time': j.get('timestamp', ''), 'session': f.split('/')[-3], 'args': j.get('args') or {},
                     'hours': (j.get('durationMs') or 0) / 3.6e6})
    return sorted(runs, key=lambda r: r['time'])


def agents_of(d, run, detail=False):
    out = []
    for f in glob.glob(f"{d}/{run['session']}/subagents/workflows/{run['id']}/agent-*.jsonl"):
        meta_path = f[:-len('.jsonl')] + '.meta.json'
        meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
        a = analyse(f, detail)
        a['label'] = meta.get('description', os.path.basename(f))
        a['role'] = re.split(r'[:#]', a['label'])[0]
        a['type'] = meta.get('agentType', '?')
        out.append(a)
    return sorted(out, key=lambda a: a['label'])


def print_run(d, run, detail):
    agents = agents_of(d, run, detail)
    tot = collections.Counter()
    for a in agents:
        tot.update(a['tok'])
    lanes = ', '.join(l.get('name', '?') for l in run['args'].get('lanes', []))
    print(f"\n{run['id']}  {run['name']}  {run['time'][:16]}  {run['status']}  {run['hours']:.1f}h  lanes: {lanes}")
    print(f"  {'agent':34} {'type':18} {'turns':>5} {'base':>6} {'peak':>6} {'c.read':>8} {'c.write':>8} {'output':>8} {'weighted':>9}")
    for a in agents:
        t = a['tok']
        print(f"  {a['label'][:34]:34} {a['type'][:18]:18} {a['turns']:5} {a['base'] / 1e3:5.0f}k {a['peak'] / 1e3:5.0f}k "
              f"{m(t['cache_read'])} {m(t['cache_write'])} {m(t['output'])} {m(weighted(t))}")
    roles = collections.defaultdict(collections.Counter)
    for a in agents:
        roles[a['role']].update(a['tok'])
    print('  by role: ' + '   '.join(f'{r} {m(weighted(c)).strip()}' for r, c in sorted(roles.items(), key=lambda kv: -weighted(kv[1]))))
    print(f"  total: weighted {m(weighted(tot)).strip()}  (cache read {m(tot['cache_read']).strip()}, "
          f"cache write {m(tot['cache_write']).strip()}, output {m(tot['output']).strip()}), {len(agents)} agents")
    if detail:
        cats = collections.defaultdict(collections.Counter)
        for a in agents:
            for k, v in a['cats'].items():
                cats[k].update(v)
        print('  where the context went (tool results; carry = tokens x later turns that re-read them):')
        for k, v in sorted(cats.items(), key=lambda kv: -kv[1]['carry'])[:12]:
            print(f"    {k:22} {v['tokens'] / 1e3:7.0f}k tokens   carry {m(v['carry'])}")
    return tot, len(agents)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('runs', nargs='*', help='workflow run ids (default: the latest run)')
    ap.add_argument('--all', action='store_true', help='every run, one line each')
    ap.add_argument('--detail', action='store_true', help='where the context went, per run')
    ap.add_argument('--sessions', action='store_true', help='also the sessions that ran the workflows')
    o = ap.parse_args()
    d = project_dir()
    runs = runs_in(d)
    if not runs:
        sys.exit('wave-cost: no workflow runs found')
    if o.all:
        grand = collections.Counter()
        print(f"{'run':18} {'workflow':16} {'start':16} {'status':10} {'agents':>6} {'weighted':>9} {'per agent':>9}")
        for r in runs:
            ags = agents_of(d, r)
            t = collections.Counter()
            for a in ags:
                t.update(a['tok'])
            grand.update(t)
            print(f"{r['id']:18} {str(r['name'])[:16]:16} {r['time'][:16]:16} {str(r['status'])[:10]:10} {len(ags):6} "
                  f"{m(weighted(t))} {m(weighted(t) / max(len(ags), 1))}")
        print(f"\nall runs: weighted {m(weighted(grand)).strip()}  cache read {m(grand['cache_read']).strip()}  "
              f"cache write {m(grand['cache_write']).strip()}  output {m(grand['output']).strip()}")
    else:
        wanted = o.runs or [runs[-1]['id']]
        by_id = {r['id']: r for r in runs}
        for rid in wanted:
            if rid not in by_id:
                sys.exit(f'wave-cost: unknown run {rid}')
            print_run(d, by_id[rid], o.detail)
    if o.sessions:
        print('\norchestrating sessions (the main transcript, subagents excluded):')
        for s in sorted({r['session'] for r in runs}):
            f = f'{d}/{s}.jsonl'
            if os.path.exists(f):
                a = analyse(f)
                print(f"  {s[:8]}  turns {a['turns']:4}  peak {a['peak'] / 1e3:4.0f}k  weighted {m(weighted(a['tok']))}  "
                      f"(cache read {m(a['tok']['cache_read']).strip()})")


if __name__ == '__main__':
    main()

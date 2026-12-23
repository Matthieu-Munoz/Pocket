"""Keel evidence ledger. Exit 1 for invalid records, 2 for open cases.

A closed finding explicitly pairs a preserved failed case with a current passed
retest. Keep both in raw totals. Only the exact failed case is superseded, and
only after all its findings close. Artifact hashes and reviewer labels cannot
establish who ran a test or what free-form evidence means. Review those by hand.
"""
import collections
import hashlib
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent
REPO = ROOT.parents[1]
STATUSES = ("planned", "exercised", "passed", "failed", "blocked", "unverified", "inapplicable")
SOURCES = ("source", "intent", "runtime", "native", "audit", "history")


def lines(path):
    return [json.loads(x) for x in path.read_text().splitlines() if x.strip()]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def ancestor(before, after):
    return all(isinstance(s, str) and re.fullmatch("[0-9a-f]{40}", s)
               for s in (before, after)) and subprocess.call(
        ["git", "merge-base", "--is-ancestor", before, after], cwd=REPO) == 0


def covers_fix(fix, original, retest):
    if not isinstance(fix, str) or not re.fullmatch("[0-9a-f]{8,40}", fix):
        return False
    # The findings ledger uses abbreviated commit IDs. Reject ambiguous prefixes.
    resolved = subprocess.run(
        ["git", "rev-parse", "--verify", "--quiet", fix + "^{commit}"],
        cwd=REPO, text=True, capture_output=True)
    commit = resolved.stdout.strip()
    before = original.get("revision")
    if (resolved.returncode or not commit.startswith(fix) or before == commit
            or not ancestor(before, commit) or not ancestor(commit, retest.get("revision"))):
        return False
    paths = original.get("inputs", [])
    if (not paths or not retest.get("inputs")
            or any(not isinstance(p, str) or not p or pathlib.Path(p).is_absolute()
                   or ".." in pathlib.Path(p).parts for p in paths)):
        return False
    historical = subprocess.check_output(
        ["git", "--literal-pathspecs", "ls-tree", "-r", "--name-only", "-z", before, "--", *paths],
        cwd=REPO, text=True).split("\0")
    changed_paths = subprocess.check_output(
        ["git", "diff", "--name-only", "-z", commit + "^", commit],
        cwd=REPO, text=True).split("\0")
    return set(paths) <= set(historical) and bool(
        set(changed_paths).intersection(paths, retest["inputs"]))


def value(field):
    """Some fixtures serialize exact JSON assertions inside JSONL strings."""
    if isinstance(field, str):
        try:
            field = json.loads(field)
        except ValueError:
            return field.strip()
    return field


def canonical(field):
    return json.dumps(value(field), sort_keys=True)


def independent(ref, row, original, retest):
    target = ("requirement", "surface", "entry", "platform", "variant",
              "state", "action", "expected", "fixture")
    author, first, second = (str(name or "").strip().casefold() for name in
                             (row.get("author"), original.get("reviewer"), retest.get("reviewer")))
    prior = {item.get("sha256") for item in original.get("evidence", [])}
    return (original.get("status") == "failed" and retest.get("status") == "passed"
            and ref in original.get("findings", []) and ref in retest.get("findings", [])
            and all(original.get(k) == retest.get(k) for k in target)
            and set(original.get("links", [])) <= set(retest.get("links", []))
            and author and first and second and second not in (author, first)
            and any(item.get("sha256") not in prior for item in retest.get("evidence", []))
            and canonical(original.get("observed")) != canonical(retest.get("observed"))
            and covers_fix(row.get("fix"), original, retest))


def superseded(case, findings):
    """A closed case → retest link is checked separately by validate()."""
    refs = case.get("findings", [])
    return (case.get("status") == "failed" and bool(refs)
            and all(findings.get(ref, {}).get("case") == case.get("id")
                    and findings.get(ref, {}).get("status") == "closed" for ref in refs))


def structured_witnesses(path):
    """Check explicit assertions. Raw traces and mixed, unnamed suites need human review."""
    try:
        records = lines(path) if path.suffix == ".jsonl" else [json.loads(path.read_text())]
    except (ValueError, UnicodeDecodeError):
        return None
    if len(records) == 1 and isinstance(records[0], list):
        records = records[0]
    by_case = collections.defaultdict(list)
    for record in records:
        if not isinstance(record, dict) or not (
                {"expected", "observed", "status"} & record.keys()):
            continue
        key = record.get("id")
        if isinstance(key, str) or (key is None and len(records) == 1):
            by_case[key].append(record)
    return by_case


def validate(manifests, cases, findings, folder, changed):
    errors = []
    counts = collections.defaultdict(collections.Counter)
    expected, seen, ids = {}, set(), set()
    for name in SOURCES:
        if not manifests.get(name):
            errors.append(f"empty inventory {name}")
        for item in manifests.get(name, []):
            key = name + "/" + item.get("id", "")
            if not item.get("id") or key in expected or not item.get("variants"):
                errors.append(f"invalid or duplicate item {key}")
            expected[key] = set(item.get("variants", []))
    if not cases:
        errors.append("empty case ledger")
    all_ids = {row.get("id") for row in cases}
    by_id = {}
    files, witnesses = {}, {}
    for case in cases:
        key = case.get("id", "")
        if key in ids:
            errors.append(f"duplicate case {key}")
        ids.add(key)
        by_id[key] = case
        for field in ("id", "owner", "requirement", "surface", "platform", "area",
                      "entry", "state", "action", "expected", "next", "variant", "fixture", "links"):
            if not case.get(field):
                errors.append(f"{key} missing {field}")
        step = case.get("next")
        if (not isinstance(step, dict)
                or "effect" not in step
                or canonical(step["effect"]) != canonical(case.get("expected"))
                or not isinstance(step.get("followUp"), str)
                or not step["followUp"].strip()
                or ("case" in step and (not isinstance(step["case"], str)
                    or not step["case"] or step["case"] == key or step["case"] not in all_ids))):
            errors.append(f"{key} incomplete or dangling transition")
        state = case.get("status")
        if state not in STATUSES:
            errors.append(f"{key} invalid status")
        counts[(case.get("platform"), case.get("area"))][state] += 1
        for link in case.get("links", []):
            if case.get("variant") not in expected.get(link, set()):
                errors.append(f"{key} unknown item or variant {link}")
            seen.add((link, case.get("variant")))
        if state in ("exercised", "passed", "failed", "inapplicable"):
            for field in ("observed", "revision", "reviewer", "evidence", "inputs", "test"):
                if not case.get(field):
                    errors.append(f"{key} unsupported {state}, missing {field}")
            if state == "passed" and not any(
                    e.get("path") and e["path"] in str(case.get("test", ""))
                    for e in case.get("evidence", [])):
                errors.append(f"{key} test names no attached artifact")
            if state == "passed" and (case.get("match") is not True or not case.get("challenge")):
                errors.append(f"{key} lacks positive assertion and countercheck")
            if (state == "passed"
                    and canonical(case.get("observed")) != canonical(case.get("expected"))):
                errors.append(f"{key} observed value contradicts expected result")
            if state == "failed" and not case.get("findings"):
                errors.append(f"{key} lacks a finding")
            if state == "inapplicable" and not (case.get("guard") and case.get("reason")):
                errors.append(f"{key} invalid exclusion")
            if not superseded(case, findings) and changed(case):
                errors.append(f"{key} stale inputs")
        if state == "blocked" and not case.get("reason"):
            errors.append(f"{key} missing blocker")
        for evidence in case.get("evidence", []):
            path = (folder / evidence["path"]).resolve()
            if not path.is_relative_to(folder) or not path.is_file() or not path.stat().st_size:
                errors.append(f"{key} missing artifact")
            else:
                if path not in files:
                    files[path] = digest(path)
                if files[path] != evidence.get("sha256"):
                    errors.append(f"{key} stale artifact")
                if state == "passed" and path.suffix in (".json", ".jsonl"):
                    if path not in witnesses:
                        witnesses[path] = structured_witnesses(path)
                    results = witnesses[path]
                    if results is None:
                        errors.append(f"{key} unreadable JSON artifact {path.name}")
                        continue
                    linked = results.get(key, []) + results.get(None, [])
                    if results and not linked and len(case["evidence"]) == 1:
                        errors.append(f"{key} only evidence names a different case")
                    for result in linked:
                        if (result.get("status", "passed") != "passed"
                                or any(canonical(result[field]) != canonical(case.get(field))
                                       for field in ("observed", "expected") if field in result)):
                            errors.append(f"{key} contradictory structured evidence {path.name}")
        for ref in case.get("findings", []):
            if ref not in findings:
                errors.append(f"{key} unknown finding {ref}")
    for item, variants in expected.items():
        for variant in variants:
            if (item, variant) not in seen:
                errors.append(f"unmapped {item} {variant}")
    for ref, row in findings.items():
        if not row.get("owner") or not row.get("case") or row["case"] not in ids:
            errors.append(f"{ref} lacks owner or case")
        if row.get("status") == "closed":
            retest = by_id.get(row.get("retest"), {})
            original = by_id.get(row.get("case"), {})
            if not independent(ref, row, original, retest):
                errors.append(f"{ref} missing independent retest")
    if not any(row.get("status") in ("exercised", "passed", "failed") for row in cases):
        errors.append("no observations")
    return errors, counts


def changed(case):
    revision = case.get("revision") or ""
    if not ancestor(revision, subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=REPO, text=True).strip()):
        return True
    paths = case.get("inputs", [])
    if not paths or any(not (REPO / p).is_file() or not (REPO / p).resolve().is_relative_to(REPO)
                        for p in paths):
        return True
    return subprocess.call(["git", "diff", "--quiet", revision, "--", *paths], cwd=REPO) != 0


def main():
    folder = pathlib.Path(sys.argv[1]).resolve()
    manifests = {name: lines(folder / f"{name}.jsonl") for name in SOURCES}
    findings = json.loads((ROOT / "findings.json").read_text())
    cases = lines(ROOT / "coverage.jsonl")
    errors, counts = validate(manifests, cases, findings, folder, changed)
    total = collections.Counter()
    for pair, counter in sorted(counts.items()):
        total.update(counter)
        print(*pair, dict(counter))
    print("Total", {k: total[k] for k in STATUSES}, "applicable", sum(total.values()) - total["inapplicable"])
    print("Errors", len(errors), *errors[:10], sep="\n")
    if errors:
        sys.exit(1)
    history = [case["id"] for case in cases if superseded(case, findings)]
    print("Superseded failures", len(history), *history)
    outstanding = sum(total[k] for k in STATUSES if k not in ("passed", "inapplicable"))
    if outstanding > len(history) or any(x.get("status") != "closed" for x in findings.values()):
        sys.exit(2)


if __name__ == "__main__":
    main()

"""Keel evidence ledger. Exit 1 for invalid records, 2 for open cases."""
import collections
import hashlib
import json
import pathlib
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
    by_id = {}
    files = {}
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
            if state == "passed" and (case.get("match") is not True or not case.get("challenge")):
                errors.append(f"{key} lacks positive assertion and countercheck")
            if state == "failed" and not case.get("findings"):
                errors.append(f"{key} lacks a finding")
            if state == "inapplicable" and not (case.get("guard") and case.get("reason")):
                errors.append(f"{key} invalid exclusion")
            if changed(case):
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
            if (retest.get("status") != "passed" or ref not in retest.get("findings", [])
                    or retest.get("reviewer") == row.get("author") or not row.get("fix")):
                errors.append(f"{ref} missing independent retest")
    if not any(row.get("status") in ("exercised", "passed", "failed") for row in cases):
        errors.append("no observations")
    return errors, counts


def changed(case):
    revision = case.get("revision") or ""
    if len(revision) != 40 or any(c not in "abcdef0123456789" for c in revision):
        return True
    paths = case.get("inputs", [])
    if not paths or any(not (REPO / p).is_file() for p in paths):
        return True
    return subprocess.call(["git", "diff", "--quiet", revision, "--", *paths], cwd=REPO) != 0


def main():
    folder = pathlib.Path(sys.argv[1]).resolve()
    manifests = {name: lines(folder / f"{name}.jsonl") for name in SOURCES}
    findings = json.loads((ROOT / "findings.json").read_text())
    errors, counts = validate(manifests, lines(ROOT / "coverage.jsonl"), findings, folder, changed)
    total = collections.Counter()
    for pair, counter in sorted(counts.items()):
        total.update(counter)
        print(*pair, dict(counter))
    print("Total", {k: total[k] for k in STATUSES}, "applicable", sum(total.values()) - total["inapplicable"])
    print("Errors", len(errors), *errors[:10], sep="\n")
    if errors:
        sys.exit(1)
    if any(total[k] for k in STATUSES if k not in ("passed", "inapplicable")) or any(
            x.get("status") != "closed" for x in findings.values()):
        sys.exit(2)


if __name__ == "__main__":
    main()

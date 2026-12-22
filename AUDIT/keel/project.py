"""Generate scratch coverage manifests from independently frozen inputs."""
from pathlib import Path
import collections
import hashlib
import json
import re
import sys
from check import ROOT, SOURCES, lines, digest

scratch = Path(sys.argv[1]).resolve()
base = "e60939a5d8394debce0c90e794aec99d4462820e"
pins = {
    "native": "8d4ce8a6bd001371fe0e7a9aa2bb443eda632ae1e6e7af3008a7a170e0509a60",
    "history": "06f80ef2938f55f57e6f87b3108ece47a1c6e91999249bfcb60279056f37f1d8",
    "source": "e6768ff15b9ca3b18ab573c6631a2ebfaaf7be92cc69014bc5216f50192362c6",
    "runtime": "b23429cea3079fa8e26577ae0ff11cbcbf6e0d5ed256e852d18bce807c20c0fa",
    "intent": "76545dbfb314771a7fd101841cbac7104e051a2967477cc2182ec596377eb5b2",
}


def audit():
    if digest(scratch / "audit-base.md") != "de33e3e656c6c6a82aa5f88df7ffa2570efb104f052e41602f826cb6987cf2d5":
        raise ValueError("Script inventory changed")
    section = None
    for line in (scratch / "audit-base.md").read_text().splitlines():
        if line.startswith("## "):
            section = line[3:].split(" (")[0]
        if section == "Areas and nearby tests" or not section:
            continue
        match = re.match(r"[-|] `([^`]+)`", line)
        if match:
            name = match[1]
            yield {"entry": name, "area": section, "id": hashlib.sha256(
                (section + "/" + name).encode()).hexdigest()[:20]}


def write(handle, row):
    print(json.dumps(row, ensure_ascii=False, separators=(",", ":")), file=handle)


def evidence(path):
    return {"path": path, "sha256": digest(scratch / path)}


def project():
    output = []
    counts = collections.Counter()
    paths = {}
    for family in SOURCES:
        if family == "audit":
            rows = list(audit())
        else:
            path = scratch / family / "inventory.jsonl"
            if family in pins and digest(path) != pins[family]:
                raise ValueError(f"{family} freeze changed")
            rows = lines(path)
        with (scratch / f"{family}.jsonl").open("w") as out:
            for row in rows:
                key = family + "/" + row["id"]
                runtime = family in ("runtime", "native")
                revision = base if family == "runtime" else "b75b113c6b0c22bec7a299d8fa1f8a464e5fed04"
                example = family == "intent" and row["kind"] == "example"
                platforms = row.get("platform", "unknown").split("+") if example else [row.get("platform", "unknown")]
                variants = [f"{p} · synthetic" for p in platforms] if example else ["baseline" if runtime else "scope"]
                write(out, {"id": row["id"], "variants": variants})
                counts[family] += 1
                if family in ("source", "audit"):
                    paths.setdefault(family, set()).add(row.get("path") or row["entry"])
                if not (runtime or example):
                    continue
                for platform, variant in zip(platforms, variants):
                    record = {k: row[k] for k in ("area", "entry", "state", "action", "expected")}
                    record.update(id=row["id"] + "-" + platform if example else row["id"],
                                  platform=platform, owner="lead", links=[key], requirement=key,
                                  surface=row["area"], variant=variant,
                                  fixture="Keel dev profile" if runtime else "Synthetic · " + row["state"],
                                  status="unverified" if runtime else "planned",
                                  next="Recheck effect, back path and persistence on candidate",
                                  observed=row.get("observed"), reviewer=family if runtime else None,
                                  revision=revision if runtime else None, findings=[],
                                  evidence=[evidence(str(Path(p).relative_to(scratch)) if Path(p).is_absolute() else "runtime/" + p) for p in row.get("evidence", [])])
                    output.append(record)
    print("Inventory", counts, "concrete rows", len(output))
    for left, right in [("audit","source"), ("source","audit")]:
        diff = sorted(paths[left] - paths[right])
        print(left, "only distinct paths or names", len(diff))
        (scratch / f"{left}-only.txt").write_text("\n".join(diff)+"\n")
    with (scratch / "projected.jsonl").open("w") as out:
        for record in output:
            write(out, record)


if __name__ == "__main__":
    project()

"""Reconcile the synthetic component harness with independent cent arithmetic."""
from pathlib import Path
import json
import sys


def ledger(snapshot):
    return tuple(snapshot[key] for key in ("margin", "lines", "exceptions"))


def money(n):
    return f"{n // 100},{n % 100:02d} €"


def challenge(row):
    name = row["mode"]
    before = row["before"]
    # Fixed independent monthly margins in the synthetic world.
    start = [55235, 58235, 59735, 55236]
    if name in ("future", "jan"):
        month = "février" if name == "future" else "janvier"
        assert "Prévoir" not in before["text"]
        assert f"41 € par mois dans ton plan dès {month}" in " ".join(before["text"].split())
        assert before["margin"][1] == (58235 if name == "future" else 55535)
        assert "after" not in row
        return
    assert ledger(row["cancel"]) == ledger(before)
    if name in ("liveHabit", "liveFuture"):
        assert "after" not in row
        if name == "liveHabit":
            lines = [["Thé", 2700, "2027-01", None]]
            expected = [55235, 55535, 57035, 52536]
        else:
            lines = [["Imprévus", 4100, "2027-02", None]]
            expected = [55235, 58235, 55635, 51136]
        assert row["changed"]["lines"] == lines
        assert row["changed"]["margin"] == expected
        return
    if name in ("end", "exception", "zero"):
        start[0] -= 4100
    charge = 2500 if name in ("habit", "remove") else 3000
    for i in range(1, 4):
        start[i] -= charge
        if name == "interrupted":
            start[i] -= 30000
    if name in ("exception", "zero"):
        start[2] = 59735 - 8900
    assert row["after"]["margin"] == start
    assert ledger(row["deleted"] if name == "remove" else row["after"]) == ledger(row["reopen"])
    prev = money(row["preSave"]["margin"][1])
    assert f"passe de {prev} à {money(start[1])}" in " ".join(row["adjusted"].split())
    if name == "remove":
        assert row["deleted"]["lines"] == []
        assert "Prévoir" in row["deleted"]["text"]
        assert "dans ton plan" not in row["deleted"]["text"]
        return
    if name == "habit":
        assert before["text"].count("Septembre") == 1
        assert "43 €" in " ".join(before["text"].split())
    assert ledger(row["undo"]) == ledger(row["preSave"])


def check(path):
    rows = [json.loads(line) for line in path.read_text().splitlines() if line.startswith("{")]
    expected = {"end", "gap", "future", "jan", "exception", "zero", "interrupted",
                "habit", "liveFuture", "liveHabit", "remove"}
    if len(rows) != 22 or {(r["android"], r["mode"]) for r in rows} != {
            (platform, key) for platform in (False, True) for key in expected}:
        raise ValueError(f"{path} missing or duplicated fixture")
    failed = []
    for row in rows:
        try:
            challenge(row)
        except (AssertionError, KeyError) as error:
            failed.append((row["android"], row["mode"], repr(error)))
    print(path, len(rows), "observations", len(failed), "failed", failed)
    return bool(failed)


if __name__ == "__main__":
    if not __debug__ or len(sys.argv) < 2:
        raise ValueError("Supply the capture logs and enable assertions")
    sys.exit(any([check(Path(path)) for path in sys.argv[1:]]))

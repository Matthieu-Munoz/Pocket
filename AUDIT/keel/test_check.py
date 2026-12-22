import check
import json
from contextlib import redirect_stdout
from io import StringIO
from unittest.mock import patch
from check import SOURCES, validate, digest
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest


class Ledger(unittest.TestCase):
    def test_bad_rows(self):
        with TemporaryDirectory() as work:
            folder = Path(work).resolve()
            proof = folder / "test.log"
            proof.write_text("synthetic negative controls")
            maps = {s: [{"id": "i", "variants": ["v"]}] for s in SOURCES}
            case = {k: k for k in "id owner requirement surface platform area entry state action expected next fixture observed revision reviewer challenge test".split()}
            case.update(variant="v", status="passed", match=True, inputs=["input"], test=proof.name,
                        expected="planned", observed="planned", next={"effect":"planned", "followUp":"repeat"},
                        links=[f"{s}/i" for s in SOURCES], evidence=[{"path":proof.name, "sha256":digest(proof)}])

            def errors(rows, refs=maps, findings=None, stale=False):
                return validate(refs, rows, findings or {}, folder, lambda _: stale)[0]

            self.assertFalse(errors([case]))
            self.assertTrue(errors([], {}))
            self.assertTrue(errors([case, case]))
            self.assertTrue(errors([case], stale=True))
            self.assertTrue(errors([case], findings={"x":{"case":"id","owner":"me","status":"closed"}}))
            self.assertTrue(errors([case], {**maps, "history":[]}))
            for key, value in (("id",""),("owner",""),("links",case["links"][:-1]),
                               ("links",["bad"]),("variant","x"),("next",""),("match",False),
                               ("challenge",""),("observed",""),("evidence",[]),
                               ("status","inapplicable"),("status","blocked"),("status","oops")):
                with self.subTest(key=key, value=value):
                    self.assertTrue(errors([{**case,key:value}]))
            proof.write_text("changed")
            self.assertTrue(errors([case]))
            proof.unlink()
            self.assertTrue(errors([case]))


class Closure(unittest.TestCase):
    """Synthetic observations using the actual FIELD-001 fix and its parent."""
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.folder = Path(work.name).resolve()
        self.maps = {s: [{"id": "i", "variants": ["scope"]}] for s in SOURCES}
        for source, rows in self.maps.items():
            (self.folder / f"{source}.jsonl").write_text(json.dumps(rows[0]))
        self.fix = "4cd581510d3a593efae500ec03f6323ca9719d16"
        self.red = dict(
            id="FIELD-001", owner="lead", requirement="K22", surface="Amount",
            platform="web", area="Amount", entry="AmountEntry", state="no-preference",
            action='drop "12\\n345"', expected='{"cents": null}', observed='{"cents": 12345}',
            next={"effect": {"cents": None}, "followUp": "replay"}, fixture="synthetic Chromium", variant="scope", status="failed",
            revision="c754d839517ae4357f6c8ef0795aefb77b48245d", reviewer="discovery",
            test="replay.cjs", inputs=["apps/web/src/ui/add/amount.ts"],
            links=[f"{s}/i" for s in SOURCES], findings=["K22"],
            evidence=[self.proof("before.jsonl", '{"cents": 12345}')])
        self.green = dict(self.red, id="FIELD-001-R", revision=self.fix, reviewer="independent",
                          status="passed", match=True, test="replay.cjs after.jsonl", observed='{"cents":null}',
                          challenge="control with valid digits accepted",
                          evidence=[self.proof("after.jsonl", '{"cents": null}')])
        self.finding = dict(case="FIELD-001", owner="lead", author="lead",
                            status="closed", fix=self.fix, retest="FIELD-001-R")

    def proof(self, name, data):
        path = self.folder / name
        path.write_text(data)
        return {"path": name, "sha256": digest(path)}

    def errors(self, **changes):
        return validate(self.maps, [self.red, dict(self.green, **changes)],
                        {"K22": self.finding}, self.folder, lambda _: False)[0]

    def exit_code(self, *extra):
        (self.folder / "coverage.jsonl").write_text(
            "\n".join(map(json.dumps, [self.red, self.green, *extra])))
        (self.folder / "findings.json").write_text(json.dumps({"K22": self.finding}))
        with patch.object(check, "ROOT", self.folder), patch("sys.argv", ["check.py", str(self.folder)]), \
                redirect_stdout(StringIO()):
            try:
                check.main()
            except SystemExit as result:
                return result.code
        return 0

    def test_closed_failure_does_not_count_as_outstanding(self):
        with patch.object(check, "changed", return_value=False):
            self.assertEqual(self.exit_code(), 0)

    def test_preserved_failure_and_fresh_retest(self):
        self.assertEqual(self.exit_code(), 0)
        self.finding["fix"] = self.fix[:8]
        self.assertEqual(self.exit_code(), 0)
        for status in ("failed", "unverified", "planned", "exercised"):
            with self.subTest(status=status):
                self.assertEqual(self.exit_code(dict(self.green, id="another", status=status)), 2)
        (self.folder / "before.jsonl").write_text("tampered")
        self.assertEqual(self.exit_code(), 1)

    def test_current_retest_must_be_fresh(self):
        with patch.object(check, "changed", return_value=True) as stale:
            self.assertEqual(self.exit_code(), 1)
            stale.assert_called_once_with(self.green)

    def test_fabricated_passes(self):
        self.red.update(status="passed", revision=self.fix, test="fake",
                        match=True, challenge="claimed control")
        self.assertTrue(self.errors(test="fake", reviewer="discovery",
                                    observed=self.red["observed"], evidence=self.red["evidence"]))

    def test_independent_observation(self):
        copied = self.proof("copy.jsonl", '{"cents": 12345}')
        self.assertFalse(self.errors())
        for key, value in (("reviewer", " Discovery "), ("reviewer", "lead"), ("evidence", [copied]),
                           ("observed", '{"cents":12345}'), ("observed", '{"cents":0}'),
                           ("observed", "looks good"), ("inputs", ["apps/web/e2e/add.spec.ts"]),
                           ("revision", self.red["revision"]), ("findings", [])):
            with self.subTest(key=key, value=value):
                self.assertTrue(self.errors(**{key: value}))
        for key in ("requirement", "surface", "entry", "platform", "variant", "state",
                    "action", "expected", "fixture"):
            with self.subTest(unrelated=key):
                self.assertTrue(self.errors(**{key: "unrelated"}))

    def test_invalid_finding_or_original(self):
        for key, value in (("author", None), ("case", self.green["id"]), ("fix", "invalid")):
            with self.subTest(key=key), patch.dict(self.finding, {key: value}):
                self.assertTrue(self.errors())
        for key, value in (("revision", self.fix), ("inputs", []), ("findings", []),
                           ("inputs", [*self.red["inputs"], "missing-at-original-revision"]),
                           ("status", "unverified"), ("status", "passed")):
            with self.subTest(key=key), patch.dict(self.red, {key: value}):
                self.assertTrue(self.errors())

    def test_conflicting_free_text(self):
        transition = {"effect": "Reject the drop", "followUp": "repeat"}
        self.red.update(expected="Reject the drop", next=transition, observed="accepted 12345")
        self.green.update(expected=self.red["expected"], next=transition)
        self.assertTrue(self.errors(observed="saved 99999"))
        self.assertFalse(self.errors(observed="Reject the drop"))

    def test_named_test_and_structured_witness(self):
        for suffix in ("json", "jsonl"):
            path = "result." + suffix
            record = {"status": "passed", "expected": {"cents": None}, "observed": {"cents": None}}
            witness = [self.proof(path, json.dumps(record))]
            self.assertFalse(self.errors(test=path, evidence=witness))
            self.assertTrue(self.errors(test="missing.ts", evidence=witness))
            for bad in ({"observed": {"cents": 40000}}, {"status": "failed"},
                        {"expected": "EUR 600", "observed": "EUR 600"}):
                witness = [self.proof(path, json.dumps({**record, **bad}))]
                self.assertTrue(self.errors(test=path, evidence=witness))

    def test_incomplete_or_unreadable_evidence(self):
        for body in ('{"status":"failed","id":"FIELD-001-R"}', '{"status":"failed"}',
                     '{"id":"other","status":"passed","expected":1,"observed":1}',
                     '{"observed":"EUR 400","id":"FIELD-001-R"}', '{malformed'):
            with self.subTest(body=body):
                self.assertTrue(self.errors(test="only.json", evidence=[self.proof("only.json", body)]))

    def test_transition(self):
        step = self.green["next"]
        self.assertFalse(self.errors(next={**step, "case": self.red["id"]}))
        for invalid in ("NO-SUCH-TRANSITION", {**step, "case": self.green["id"]}, {}, {**step, "case": "absent"},
                        {**step, "effect": {"cents": 10}}, {**step, "followUp": " "}):
            with self.subTest(invalid=invalid):
                self.assertTrue(self.errors(next=invalid))


if __name__ == "__main__":
    unittest.main()

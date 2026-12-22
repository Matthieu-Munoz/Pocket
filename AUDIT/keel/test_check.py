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
            case.update(variant="v", status="passed", match=True, inputs=["input"],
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
            fix = "f1d3219c85559b07c6ba3d45007d952b4238157e"
            later = "6626ab88037dbf2e66c9071b7b865ba4004ce1b8"
            original = {**case, "findings": ["K"], "status": "unverified"}
            retest = {**case, "findings": ["K"], "id": "second", "revision": later,
                      "inputs": ["packages/shared/src/engine/close.ts"]}
            finding = {"case":"id", "owner":"lead", "status":"closed", "fix":fix,
                       "author":"writer", "retest":"second"}
            def rejected(replacement=retest, record=finding):
                return errors([original, replacement], findings={"K": record})
            self.assertFalse(rejected())
            for key in ("requirement", "surface", "entry", "platform", "variant", "state", "action", "expected", "fixture"):
                with self.subTest(unrelated=key):
                    self.assertTrue(rejected({**retest, key:"unrelated"}))
            self.assertTrue(rejected({**retest, "revision":"e60939a5d8394debce0c90e794aec99d4462820e"}))
            self.assertTrue(rejected({**retest, "inputs":["README.md"]}))
            self.assertTrue(rejected({**retest, "reviewer":"writer"}))
            self.assertTrue(rejected(record={**finding, "author":None}))
            self.assertTrue(rejected(record={**finding, "case":"second"}))
            self.assertTrue(rejected(record={**finding, "fix":"invalid"}))
            proof.write_text("changed")
            self.assertTrue(errors([case]))
            proof.unlink()
            self.assertTrue(errors([case]))


if __name__ == "__main__":
    unittest.main()

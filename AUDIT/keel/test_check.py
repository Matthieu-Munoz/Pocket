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
            proof.write_text("changed")
            self.assertTrue(errors([case]))
            proof.unlink()
            self.assertTrue(errors([case]))


if __name__ == "__main__":
    unittest.main()

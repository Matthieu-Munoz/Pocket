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


def audit(name="audit-base.md", checksum="de33e3e656c6c6a82aa5f88df7ffa2570efb104f052e41602f826cb6987cf2d5"):
    if digest(scratch / name) != checksum:
        raise ValueError("Script inventory changed")
    section = None
    for line in (scratch / name).read_text().splitlines():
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


def source_union(baseline):
    """Keep retired candidates visible and include unindexed files explicitly."""
    freezes = [
        ("rescan", "255e7380d1d41e779e6b257b36d6ab6d5eed3c2f1264e525131c9c3312e56f8d",
         "9fb90f3df72d35707c4139b7308351545af0bb0fba6780715ba320694bf1021f"),
        ("book-map", "ab12447123d6bd6cc930528aae776a793d42cea1c4144aa1fe64320ec1cb630c",
         "f47cc9b5c62502f3917e22d070a39d70d6455720874a7515f7092746541ab540"),
        ("signed2-map", "bf91de1da4171622788826d2a74f6772815cc3bfa10dca399a6c7a63547d21ad",
         "4a963542f242e5c46c52a6dbade99af20c243ef86a3c3abf32c94c3600ebc2ab"),
        ("latest-map", "99b9a30676e3252294d35da7453ae05dfb3fa7e0a078dfc5aa765d73fdbb1b75",
         "1d534770eaa311c39c65ce5274ea132b8931675502d58bcbe63a200a418cf8b0"),
        ("route-map", "967c1aedd82d9738a26d07aae1ddf81f686e15c44ba41862018fd5837d001947",
         "33a9aee29474975d69b648975016e85bb41247f71f4df7fa3b1a42e50de9e36b"),
        ("candidate-map", "967c1aedd82d9738a26d07aae1ddf81f686e15c44ba41862018fd5837d001947",
         "3858a3f604491952d149b14d948e181435c3033566e7d72688c1051d925ca5dd"),
        ("final-map", "967c1aedd82d9738a26d07aae1ddf81f686e15c44ba41862018fd5837d001947",
         "7a2d1586283cf74d8a1a5d55ef2ed4a1db8e5840984eb644d4ff945b856c081f"),
        ("week-map", "d8d4fd2e879237820d98cb1dd723aa41a037b90e2d9e9cd5e2368c81b465b0d7",
         "0b31e486e5aabe156dc40b888ccfe3786fff7e2dac14efa1a90a900eacdcbbfe"),
        ("signed-width-map", "d8d4fd2e879237820d98cb1dd723aa41a037b90e2d9e9cd5e2368c81b465b0d7",
         "8dc415171268997c01e7d7836da039ecbb61ce022f3d66787d08f2ebdd83b65b"),
        ("release-map", "d8d4fd2e879237820d98cb1dd723aa41a037b90e2d9e9cd5e2368c81b465b0d7",
         "946befd494512dbdf59363ddcd4b6a15022691ab640474da4fba6601c2650199"),
        ("zoom-map", "d8d4fd2e879237820d98cb1dd723aa41a037b90e2d9e9cd5e2368c81b465b0d7",
         "bfe8422dcf81268981d753dcd7fd9fcbede29b7b0cba6a2c68c29bdac52052b0"),
        ("receipt-map", "d8d4fd2e879237820d98cb1dd723aa41a037b90e2d9e9cd5e2368c81b465b0d7",
         "035ebb14c8741ced79454f7e18c2e9f32ab5e0442eaddd33f5fb8e81625aa255"),
        ("keyboard-map", "d8d4fd2e879237820d98cb1dd723aa41a037b90e2d9e9cd5e2368c81b465b0d7",
         "88bd273d89de56f7439c350e9b5b94fd7da481b405d8aa937d5bfeaa7da31bab"),
        ("resolved-map", "d8d4fd2e879237820d98cb1dd723aa41a037b90e2d9e9cd5e2368c81b465b0d7",
         "739403e9ff17474eb2314b04cba23652acedb9a192b0b9c08a899d67d2ec5e06"),
        ("destination-map", "10bbd2cc2f9585a5dc4858eb8136f7f0af42ee7ea2cb358d3072069df7e72768",
         "d30a2f582f2532cd1384dd17ce9118109d19c92326cfed63859e0bd852092b82"),
        ("debt-map", "703e98ab9585d28957de3f07485b0d8e8d536d202bdb4387e543778c6118c4f3",
         "bd5655cb94ded84517461877f29267c3fd81db44e9467987dc744bc213076c93"),
        ("clocked-map", "9a4c1a559ed343f9496b68d21bf0ce8cc038dfdac4e0d9586a285be15ef4e0c1",
         "af75c487641251df394f5f383f37a219715ee933c62cd2ccc2bbd739260c4f69"),
        ("cleared-map", "9a4c1a559ed343f9496b68d21bf0ce8cc038dfdac4e0d9586a285be15ef4e0c1",
         "dbcf5918ff871fd1b5d34c71e5f2599d4adbba3505a8a1ad455395e93395567e"),
        ("restore-map", "9a4c1a559ed343f9496b68d21bf0ce8cc038dfdac4e0d9586a285be15ef4e0c1",
         "87bb48f5c2e6e9042a513188ec48ad289cabe91e421bc86679b435fac57ce381"),
        ("stable-map", "49474f46d9953b9eaa31cea31142287212938d36c4c34b6619dcf60f7ba3c0f9",
         "9fccffd05c35816407a3cddc223ec11e0037fc6cbb9fb450485931fa5748daa1"),
        ("fused-map", "57f78ca1d00758f4fbd7ba59c9ff81e2f1a86986661e4ab264fa831d01dc2415",
         "c67be3a2ddf8be6a020fca3239de603dedde9e56ac8901507dce3310bb0d3025"),
        ("harbor-map", "6c78c9ed72e658172caca01abed5ef232c3747ec5d5ace5b2c597ea78cbc7084",
         "48b33b87bd6bbb4b9521d4a5dd533c7c0dd81958803ec240db232d0cd696eb2f"),
        ("beacon-map", "4862ffb512c3781060277886444cd66651c05a5b576441177c46c3ceb12c7d4e",
         "4d7b61313161a3dbc5939c08fbaab1a59e74d1a3b07d7cfb08f9618bcf219b5d"),
        ("order-map", "62be0617ce7d424fcaf797e33874955e2ded3527c170c5cfa207426e8689108e",
         "2ebc3e7da17e8aa928e24c3e9b8e667302579bb6cf669cd0190ac9c7586268d1"),
        ("lifeline-map", "0bce8802d1938824e1b757facbc995a8b56db3de8d5bf29acf787a76f7186284",
         "e361dfeeb98be1d9034849bff7c37f1f38e38767f60074ece5b4a7a8e53faab1"),
        ("wipe-map", "567c3ebf6ca59b7bc2434c89c4a61b417f689f15432a78852ada1ba1bbf284ad",
         "3a814a6edddfe3e08587f13af0cc70417345b86c28b725bc1ddc2c2914dd40f6"),
        ("lens-map", "ed7092f8dc28888209a067106134ae3462a19e3854ce0853f9fd37459dbc4169",
         "3aa5b4223806c43a2756f6f3ff49bd8249bca2303dfd3f1b5d889574b572bcfd"),
        ("loft-map", "8ff4cf8fa38dde3ead446f13f568e7903c2cf8e1bca158bf3b1138f933332037",
         "ac2230940c3a4400e01379ee2d07df16dfc13506dcd40b8fdeeb312c91c7566f"),
        ("bay-map", "b75f7841346463d33b9a2aa15c0a0a5899dd50c1546485f6e7187e5697a05715",
         "3c7c9036bb230169585c86e7c6d61596bf7f8c5be87f3621a3deb633b2fc1d73"),
        ("tidal-map", "a1345bddb0cc5943d269b28414d36802a73a382ecfd23d30fbbe4cc93c541db0",
         "e5d1b638c020ac41f31fe78859dc17a897f08abf2ccc5225a4f2e2455eb9ad51"),
        ("lake-map", "12322a601c96c201ccd5ec79d0a697c430bd10d1c1dc7c5f4780c0c39d01e2b5",
         "e33e96c870cef0daeafd44e519857f599bc59c6c5bceecdfc687895bc44a5646"),
    ]
    current, unindexed = [], {}
    for folder, files_pin, inventory_pin in freezes:
        root = scratch / folder / "source"
        paths = root / "files.jsonl"
        new = root / "inventory.jsonl"
        if digest(paths) != files_pin or digest(new) != inventory_pin:
            raise ValueError(f"{folder} freeze changed")
        scanned = {row["id"] for row in current}
        current.extend(row for row in lines(new) if row["id"] not in scanned)
        covered = {row["path"] for row in current}
        for row in lines(paths):
            if row["path"] not in covered:
                unindexed.setdefault(row["path"], row)
    known = {row["id"] for row in baseline}
    omitted = [dict(row, id="file-" + hashlib.sha256(row["path"].encode()).hexdigest()[:20])
               for row in unindexed.values()]
    with (scratch / "source-unindexed.jsonl").open("w") as out:
        for row in omitted:
            write(out, row)
    print("File-only candidate obligations", len(omitted))
    return baseline + [row for row in current if row["id"] not in known] + omitted


def project():
    output = []
    counts = collections.Counter()
    paths = {}
    for family in SOURCES:
        if family == "audit":
            # Extend the app inventory with the review tool as its own target.
            if not (ROOT / "check.py").is_file():
                raise ValueError("Missing Keel checker")
            rows = list(audit()) + [{"id": "keel-proof", "entry": "AUDIT/keel/check.py"}]
            known = {row["id"] for row in rows}
            added = audit("resolved-map/audit.md", "8797637ba187f010f9141546bc6dd292821930dce0bf578c642d86ac34c4a036")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("destination-map/audit.md", "bc8736f48b06efb6222f6164e0bdd5c72cadc59c5e83616abeb2a70bbac85c3c")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("debt-map/audit.md", "b094775012be98828972879acf5125b76dd33c610ac6bd12e134f174b15725fb")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("clocked-map/audit.md", "5021736ed8f8f7fe02790a49dcf6ab60f3a03aecbdc0a828ecc170a8c7ab1200")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("cleared-map/audit.md", "5021736ed8f8f7fe02790a49dcf6ab60f3a03aecbdc0a828ecc170a8c7ab1200")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("restore-map/audit.md", "11a043bc99496f8a4551e4626e08dc384d2553f5a51bce97216b7a8b4b21133d")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("stable-map/audit.md", "093890279e0574ce2463e78e8f5c4f18af4708c0869df0672526d7655d8c5aa5")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("fused-map/audit.md", "6d38ce4133071ce3c7aabf7c2679a50142d9d839acfc07fac4b9af030febb1bd")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("harbor-map/audit.md", "fb9948342d0865b3904cd98436777ac2931a2457fa6e5e177340e9c8ae8273ab")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("beacon-map/audit.md", "0591da935f8314d0a88c33e56b6803ac5b39e92d9e6f8a1f296d3d2020bc4058")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("order-map/audit.md", "0591da935f8314d0a88c33e56b6803ac5b39e92d9e6f8a1f296d3d2020bc4058")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("lifeline-map/audit.md", "d0a167dfe0cf4366435b96944ececebfcb1fcd601a112d9de8af99ad9f39d5e2")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("wipe-map/audit.md", "2d438191f3662411b4cbc243ad519e1cb915e42a64fcad057a79f6c0997c2390")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("lens-map/audit.md", "1f66cc14b02bbefe3f0d750deb18b402c3c77683f660dc49b2e6787a4403745a")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("loft-map/audit.md", "94a3bf3ebe5d7da2414172c73f598789cb32b70db4d846e99496b0fc21339efb")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("bay-map/audit.md", "c2bbcf5678427b413fabc38183ec9237dc590c324fefbb07cb5e8b4c884c1180")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("tidal-map/audit.md", "ede142d01265a967fd3c4f7aae0477640ab52a594c2964990f74cad8a9ded053")
            rows.extend(row for row in added if row["id"] not in known)
            known = {row["id"] for row in rows}
            added = audit("lake-map/audit.md", "ede142d01265a967fd3c4f7aae0477640ab52a594c2964990f74cad8a9ded053")
            rows.extend(row for row in added if row["id"] not in known)
        else:
            path = scratch / family / "inventory.jsonl"
            if family in pins and digest(path) != pins[family]:
                raise ValueError(f"{family} freeze changed")
            rows = lines(path)
            if family == "source":
                rows = source_union(rows)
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

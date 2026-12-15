"""Prepare the pinned Norway test split for the offline JavaScript evaluator."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
from urllib.request import urlopen
import zipfile

URL = "https://codeload.github.com/linnaeushuang/pensieve-pytorch/zip/4c1ecda7f6cd3f4cf17cacb8c3ea3cb4b82cc37f"
SHA = "f83e2f081aebf0e371dd03264ab0bc9392726cdfacb885def50975b2e064e86a"
ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument("folder", type=Path)
ap.add_argument("--download", action="store_true")
args = ap.parse_args()
args.folder.mkdir(exist_ok=True, parents=True)
path = args.folder/"norway.zip"
if not path.exists() and args.download:
    with urlopen(URL, timeout=40) as r:
        data = r.read()
    if hashlib.sha256(data).hexdigest() != SHA:
        raise ValueError("Archive changed")
    path.write_bytes(data)
if hashlib.sha256(path.read_bytes()).hexdigest() != SHA:
    raise ValueError("Archive changed")
traces = {}
with zipfile.ZipFile(path) as z:
    for entry in sorted(z.namelist()):
        if "/data/cooked_test_traces/norway_" not in entry:
            continue
        data = z.read(entry).decode("ascii").strip().splitlines()
        samples = [tuple(map(float, row.split())) for row in data]
        # Integrate each Mbps reading up to the following timestamp.
        counter = [(0, 0)]
        cumulative = 0
        for (t, speed), (end, _) in zip(samples, samples[1:]):
            if end <= t or speed < 0:
                raise ValueError("invalid time or rate")
            cumulative += (end-t)*speed*125000
            counter.append([end, round(cumulative)])
        traces[Path(entry).name] = counter
assert len(traces) == 142
(args.folder/"traces.json").write_text(json.dumps(traces), encoding="utf-8")
subprocess.run(["node", str(Path(__file__).with_name("evaluate.js")), str(args.folder)], check=True)

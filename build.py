"""Bundle a public demo by default. Only numeric private observations are accepted."""
from datetime import datetime
import json
from pathlib import Path
import sys
import tempfile

ROOT = Path(__file__).resolve().parent


def web(name):
    return (ROOT/"web"/name).read_text(encoding="utf-8")


def build(out, rows=None, as_of=None):
    payload = {}
    if rows:
        if not all(len(r) == 7 and all(v is None or isinstance(v, (int, float)) for v in r) for r in rows):
            raise ValueError("Expected numeric samples")
        stamp = datetime.now() if as_of is None else datetime.fromtimestamp(as_of)
        payload = {"rows": rows, "time": stamp.astimezone().strftime("%Y-%m-%d %H:%M:%S %z")}
    content = web("index.html")
    for key, data in {"CSS": web("style.css"), "DATA": json.dumps(payload, allow_nan=False),
                      "APP": "\n".join(web(n+".js") for n in ("model", "coast", "ui"))}.items():
        assert content.count("/* "+key+" */") == 1
        content = content.replace("/* "+key+" */", data)
    out.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile(dir=out.parent, mode="w", encoding="utf-8", newline="\n", delete=False) as f:
        f.write(content)
    Path(f.name).replace(out)


if __name__ == "__main__":
    build(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/"dist/ByteTide.html")

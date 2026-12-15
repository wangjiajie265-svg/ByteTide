"""Read cumulative committed download counters. No paths, URLs or account IDs are queried."""
from contextlib import closing
from dataclasses import dataclass
import hashlib
import os
from pathlib import Path
import sqlite3


@dataclass(frozen=True)
class Snapshot:
    key: str
    total: int
    done: int
    finished: int
    partial: int
    pending: int
    active: int


def database():
    base = Path(os.environ["APPDATA"]) / "baidu/BaiduNetdisk/module/BrowserEngine/users"
    options = [p for p in base.glob("*/transmission.db") if p.with_name("transmission.db-wal").is_file()]
    if len(options) != 1:
        raise ValueError("Expected one open transfer database. Pass --db for an explicit path.")
    return options[0]


def snapshot(path, expected=None):
    # The parent counter can lag behind active child partials. It must
    # reconcile exactly with the outstanding children in the SAME snapshot.
    with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro", uri=True, timeout=.8)) as db:
        db.execute("PRAGMA query_only=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        rows = db.execute("""
            SELECT r.trans_id, r.file_size, r.complete_size, SUM(c.file_size),
                   SUM(c.complete_size), COUNT(*), SUM(CASE WHEN c.status=2 THEN 1 ELSE 0 END),
                   SUM(CASE WHEN c.complete_size BETWEEN 0 AND c.file_size AND c.file_size>0 THEN 0 ELSE 1 END)
            FROM download_file r
            JOIN download_file c ON r.trans_id=c.root_trans_id
            WHERE r.isdir=1 AND c.isdir=0
            GROUP BY r.trans_id, r.file_size, r.complete_size
        """).fetchall()
    choices = []
    for identity, total, finished, size, partial, count, active, bad in rows:
        key = hashlib.sha256(str(identity).encode()).hexdigest()[:24]
        if (expected is not None and key != expected) or (expected is None and not active):
            continue
        if bad or total <= 0 or not 0 <= finished <= total or finished+size != total:
            raise ValueError("Folder totals do not reconcile. Refusing to guess progress.")
        choices.append(Snapshot(key, total, finished+partial, finished, partial, count, active))
    if len(choices) != 1:
        raise ValueError("Expected a single active folder queue. No completion assumed.")
    return choices[0]

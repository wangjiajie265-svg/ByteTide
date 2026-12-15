"""Capture a bounded progress log, never controlling or restarting a client."""
import argparse
import csv
import os
from pathlib import Path
import time

from counter import database, snapshot


def host_bytes():
    """All host writes are only an activity hint, never bytes transferred."""
    import psutil
    totals = {}
    for proc in psutil.process_iter(["name"]):
        if (proc.info["name"] or "").lower() != "baidunetdiskhost.exe":
            continue
        try:
            totals[(proc.pid, proc.create_time())] = proc.io_counters().write_bytes
        except psutil.Error:
            pass
    return totals


def capture(out, path, seconds, period, use_io, render=None):
    key = total = None
    start = time.monotonic()
    previous, activity = {}, 0
    rows = []
    out.parent.mkdir(exist_ok=True, parents=True)
    with out.open("x", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream)
        writer.writerow(["seconds", "done", "total", "writes", "finished", "active", "pending"])
        while True:
            state = snapshot(path, key)
            if key is None:
                key, total = state.key, state.total
            if total != state.total:
                raise ValueError("Folder size changed. Start a new observation.")
            elapsed = round(time.monotonic()-start, 3)
            if use_io:
                now = host_bytes()
                for identity, value in now.items():
                    if identity in previous:
                        activity += max(0, value-previous[identity])
                previous = now
            row = [elapsed, state.done, state.total, activity if use_io else None,
                   state.finished, state.active, state.pending]
            rows.append(row)
            writer.writerow(row)
            stream.flush()
            if render:
                render(rows)
            if elapsed >= seconds or state.done == state.total:
                return
            time.sleep(max(.01, min(period, seconds-elapsed)))


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    source = ap.add_mutually_exclusive_group(required=True)
    source.add_argument("--db", type=Path, help="path to an open transmission.db")
    source.add_argument("--baidu", action="store_true", help="find one open Windows desktop database")
    ap.add_argument("--output", type=Path, required=True, help="new .csv path outside the repository")
    ap.add_argument("--seconds", type=int, default=600)
    ap.add_argument("--period", type=int, default=5)
    ap.add_argument("--io", action="store_true", help="also report aggregate client-host writes (psutil)")
    ap.add_argument("--report", action="store_true", help="write an offline HTML snapshot alongside the CSV")
    args = ap.parse_args()
    if not 1 <= args.seconds <= 86400 or not 1 <= args.period <= 300:
        ap.error("Duration must be 1–86400 seconds and sample period 1–300 seconds")
    if args.output.suffix.lower() != ".csv":
        ap.error("Expected a new .csv output")
    render = None
    if args.report:
        from build import build
        report = args.output.with_suffix(".html")
        if report.exists():
            ap.error("Report already exists. Choose another output.")
        def render(rows):
            build(report, rows)
    capture(args.output, args.db or database(), args.seconds, args.period, args.io, render)


if __name__ == "__main__":
    main()

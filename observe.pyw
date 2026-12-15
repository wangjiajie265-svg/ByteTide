"""Optional Windows desktop launcher. Double-click with Python 3.10+ and Tk."""
from datetime import datetime
from pathlib import Path
import csv
import importlib.util
import os
import sqlite3
import time
import tkinter as tk
from tkinter import filedialog, messagebox

from counter import database, snapshot
from capture import host_bytes
from build import build


class Session:
    """Only starts sampling after explicit Start, or when the launcher is opened with a destination."""
    def __init__(self, folder, duration=600):
        self.duration = duration
        self.rows = []
        self.db = database()
        self.key = self.total = None
        self.io = 0 if importlib.util.find_spec("psutil") else None
        self.previous = {}
        self.start = time.monotonic()
        self.path = Path(folder)/datetime.now().strftime("ByteTide-%Y%m%d-%H%M%S")
        self.report = self.path.with_suffix(".html")
        self.csv = self.path.with_suffix(".csv")
        if self.report.exists() or self.csv.exists():
            raise FileExistsError
        self.sample()

    def sample(self):
        state = snapshot(self.db, self.key)
        if self.total is not None and state.total != self.total:
            raise ValueError("Size changed")
        self.key, self.total = state.key, state.total
        elapsed = round(time.monotonic()-self.start, 3)
        if self.io is not None:
            now = host_bytes()
            for process, value in now.items():
                if process in self.previous:
                    self.io += max(0, value-self.previous[process])
            self.previous = now
        row = [elapsed, state.done, state.total, self.io, state.finished, state.active, state.pending]
        with self.csv.open("a" if self.rows else "x", encoding="utf-8", newline="") as stream:
            log = csv.writer(stream)
            if not self.rows:
                log.writerow(["seconds", "done", "total", "writes", "finished", "active", "pending"])
            log.writerow(row)
        self.rows.append(row)
        build(self.report, self.rows)
        return row

    @property
    def complete(self):
        last = self.rows[-1]
        return last[0] >= self.duration or last[1] == last[2]


def main(default_folder=None):
    root = tk.Tk()
    root.title("ByteTide · 潮速")
    root.geometry("510x327")
    root.resizable(False, False)
    root.configure(bg="#f1f5fb")
    bar = tk.Frame(root, bg="#214fd6", height=108)
    bar.pack(fill="x")
    bar.pack_propagate(False)
    tk.Label(bar, text="ByteTide   /   百度网盘只读采样", fg="white", bg="#214fd6",
             font=("Microsoft YaHei UI", 11, "bold")).pack(anchor="w", padx=23, pady=(16, 0))
    figure = tk.Label(bar, text="等待开始", bg="#214fd6", fg="white", font=("Segoe UI", 23, "bold"))
    figure.pack(anchor="w", padx=21)
    status = tk.Label(root, text="每 5 秒采样一次，最多 10 分钟。可随时停止。", anchor="w",
                      bg="#f1f5fb", fg="#193366", font=("Microsoft YaHei UI", 11))
    status.pack(fill="x", padx=22, pady=(21, 3))
    info = tk.Label(root, text="先在网盘中启动一个文件夹下载任务。仅记录数值，\n不会启动或暂停下载。打开报告后刷新页面可读取新数据。",
                    justify="left", bg="#f1f5fb", fg="#536681", font=("Microsoft YaHei UI", 10))
    info.pack(anchor="w", padx=22, pady=6)
    bottom = tk.Frame(root, bg="#f1f5fb")
    bottom.pack(anchor="w", padx=22, pady=14)
    session, pending = None, None

    def stop():
        nonlocal pending
        if pending is not None:
            root.after_cancel(pending)
            pending = None
        start_btn.configure(state="normal")
        stop_btn.configure(state="disabled")
        if session:
            status.configure(text=f"采样结束，共 {len(session.rows)} 条记录。可查看报告。")

    def update():
        nonlocal pending
        elapsed, done, total, *_ = session.rows[-1]
        figure.configure(text=f"{done / total:.2%}    {done/1e9:.2f} / {total/1e9:.2f} GB")
        status.configure(text=f"已采样 {len(session.rows)} 次  ·  {elapsed:.0f} / 600 秒")
        if session.complete:
            stop()
        else:
            pending = root.after(5000, advance)

    def fail():
        stop()
        messagebox.showinfo("停止采样", "无法读取唯一有效的文件夹队列，或任务已结束。"
                            "请确认百度网盘桌面端正在下载一个文件夹，并检查保存位置。已有记录保留。")

    def advance():
        nonlocal pending
        pending = None
        try:
            session.sample()
            update()
        except (ValueError, OSError, sqlite3.Error, KeyError):
            fail()

    def begin():
        nonlocal session
        folder = default_folder or filedialog.askdirectory(title="选择本机记录保存位置")
        if not folder:
            return
        try:
            session = Session(folder)
        except (ValueError, OSError, sqlite3.Error, KeyError):
            fail()
            return
        start_btn.configure(state="disabled")
        stop_btn.configure(state="normal")
        report_btn.configure(state="normal")
        update()

    def button(label, fn, bg, fg):
        b = tk.Button(bottom, text=label, command=fn, bg=bg, fg=fg, padx=13, pady=7, relief="flat",
                      cursor="hand2", font=("Microsoft YaHei UI", 10))
        b.pack(side="left", padx=(0, 12))
        return b

    start_btn = button("开始采样", begin, "#214fd6", "white")
    stop_btn = button("停止", stop, "#dfe8fd", "#1d4392")
    report_btn = button("打开报告", lambda: os.startfile(session.report), "#dfe8fd", "#1d4392")
    stop_btn.configure(state="disabled")
    report_btn.configure(state="disabled")
    root.mainloop()


if __name__ == "__main__":
    main()

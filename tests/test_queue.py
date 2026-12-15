import hashlib
import sqlite3
import tempfile
import unittest
from pathlib import Path

from counter import snapshot
from build import build
from capture import capture


class QueueTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.path = self.root/"queue #1.db"
        self.db = sqlite3.connect(self.path)
        self.addCleanup(self.db.close)
        self.db.executescript("""
            CREATE TABLE download_file (trans_id, root_trans_id, isdir, file_size, complete_size, status);
            INSERT INTO download_file VALUES (1,1,1,1000,400,2),(2,1,0,400,390,2),(3,1,0,200,40,1);
        """)

    def test_part_completed_without_double_counting(self):
        before = snapshot(self.path)
        self.assertEqual(before.done, 830)
        self.db.executescript("UPDATE download_file SET complete_size=800 WHERE trans_id=1;"
                              "DELETE FROM download_file WHERE trans_id=2;"
                              "UPDATE download_file SET status=2 WHERE trans_id=3;")
        after = snapshot(self.path, before.key)
        self.assertEqual(after.done-before.done, 10)

    def test_incomplete_parent_fails_closed(self):
        self.db.executescript("UPDATE download_file SET complete_size=0 WHERE trans_id=1;")
        with self.assertRaises(ValueError):
            snapshot(self.path)

    def test_bad_child_counter(self):
        self.db.executescript("UPDATE download_file SET complete_size=450 WHERE trans_id=2;")
        with self.assertRaises(ValueError):
            snapshot(self.path)

    def test_ambiguity_and_loss_do_not_switch_queues(self):
        before = snapshot(self.path)
        self.db.executescript("INSERT INTO download_file VALUES (4,4,1,200,0,2),(5,4,0,200,60,2);")
        with self.assertRaises(ValueError):
            snapshot(self.path)
        self.assertEqual(snapshot(self.path, before.key).done, 830)
        self.db.executescript("DELETE FROM download_file WHERE trans_id=1;")
        with self.assertRaises(ValueError):
            snapshot(self.path, before.key)

    def test_no_mutations_and_no_overwrite(self):
        out = self.root/"test.csv"
        digest = hashlib.sha256(self.path.read_bytes()).digest()
        capture(out, self.path, 0, 1, False)
        self.assertIn(",830,1000,,400,1,2", out.read_text())
        self.assertEqual(digest, hashlib.sha256(self.path.read_bytes()).digest())
        with self.assertRaises(FileExistsError):
            capture(out, self.path, 0, 1, False)
        with self.assertRaises(sqlite3.OperationalError):
            snapshot(self.root/"missing.db")
        self.assertFalse((self.root/"missing.db").exists())

    def test_public_build_cannot_include_snapshots(self):
        out = self.root/"test.html"
        build(out)
        self.assertIn('type="application/json">{}</script>', out.read_text(encoding="utf-8"))
        with self.assertRaises(ValueError):
            build(out, [[0, 1, 5, None, 0, 1, "<script>"]])


if __name__ == "__main__":
    unittest.main()

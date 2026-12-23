"""Local recovery drill using only synthetic records and a fresh destination."""
from pathlib import Path
import os
import secrets
import subprocess
import sys
import tempfile
import unittest

BACKUP = Path(__file__).with_name("backup.py")


class Recovery(unittest.TestCase):
    def command(self, *args, success=True, **changes):
        result = subprocess.run(
            [sys.executable, str(BACKUP), *map(str, args)], capture_output=True,
            env={**self.settings, **changes}, timeout=60,
        )
        self.assertEqual(result.returncode == 0, success)
        self.assertNotIn(b"PRIVATE_FIXTURE", result.stdout + result.stderr)

    def test_recovery(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        folder = Path(scratch.name).resolve()
        archives = folder / "archives"
        archives.mkdir(mode=0o700)
        key = folder / "key"
        key.write_text(secrets.token_hex(32))
        key.chmod(0o600)
        self.settings = {k: v for k, v in os.environ.items()
                         if k.upper() in {"PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP",
                                          "PYTHONPATH", "USERPROFILE", "HOME", "LOCALAPPDATA"}}
        self.settings.update(BACKUP_DIR=str(archives), BACKUP_KEY_FILE=str(key))
        import shutil
        import socket
        from pymongo import MongoClient
        binary = shutil.which("mongod") or os.environ.get("TEST_MONGOD")
        if not binary:
            self.fail("Set TEST_MONGOD to a local mongod executable for the disposable test.")
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        dbpath = folder / "db"
        dbpath.mkdir()
        proc = subprocess.Popen([binary, "--bind_ip", "127.0.0.1", "--port", str(port),
                                 "--dbpath", str(dbpath), "--quiet"],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.addCleanup(proc.wait, 15)
        self.addCleanup(proc.terminate)
        uri = f"mongodb://127.0.0.1:{port}/"
        client = MongoClient(uri, serverSelectionTimeoutMS=15000)
        self.addCleanup(client.close)
        client.admin.command("ping")
        self.assertIsNone(proc.poll())
        self.settings.update(MONGODB_URI=uri + "sample", RESTORE_URI=uri + "restore_drill",
                             BACKUP_OFFLINE="1")
        source = client.sample["users"]
        source.create_index("example", unique=True)
        source.insert_one({"example": "PRIVATE_FIXTURE", "pin": "legacy", "idProof": "legacy"})
        client.sample.browser_sessions.insert_one({"obsolete": True})
        self.command("create")
        [archive] = archives.glob("*.enc")
        self.assertNotIn(b"PRIVATE_FIXTURE", archive.read_bytes())
        self.command("verify", archive)
        broken = archives / "broken.enc"
        broken.write_bytes(archive.read_bytes()[:-1])
        self.command("restore", broken, success=False)
        wrong = folder / "wrong"
        wrong.write_text(secrets.token_hex(32))
        wrong.chmod(0o600)
        self.command("restore", archive, BACKUP_KEY_FILE=str(wrong), success=False)
        self.command("restore", archive)
        self.command("restore", archive, success=False)
        restored = client.restore_drill["users"]
        row = restored.find_one()
        self.assertEqual(row["example"], "PRIVATE_FIXTURE")
        self.assertNotIn("pin", row)
        self.assertNotIn("idProof", row)
        self.assertTrue(restored.index_information()["example_1"]["unique"])
        self.assertNotIn("browser_sessions", client.restore_drill.list_collection_names())
        self.assertIn("pin", source.find_one())


if __name__ == "__main__":
    unittest.main()

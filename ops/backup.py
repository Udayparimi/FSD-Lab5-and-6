"""Encrypted application-data backups. Invoke with create, verify or restore."""
import argparse
from datetime import datetime, timezone
import os
from pathlib import Path
import secrets
import stat
import sys

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

PROJECT = "FSD-Lab5-and-6"
HEADER = b"APP-BACKUP-1/" + PROJECT.encode() + b"\n"
ROOT = Path(__file__).resolve().parents[1]
LIMIT = 128 * 1024 * 1024


def external(value):
    path = Path(value).expanduser()
    if not path.is_absolute() or path.is_symlink():
        raise ValueError("Absolute external path required")
    path = path.resolve()
    if path.is_relative_to(ROOT):
        raise ValueError("Keep data outside the checkout")
    return path


def private(path):
    if os.name == "posix" and stat.S_IMODE(path.stat().st_mode) & 0o077:
        raise PermissionError("Use owner-only permissions")


def write_new(path, content):
    with open(path, "xb", opener=lambda name, flags: os.open(name, flags, 0o600)) as stream:
        stream.write(content)
        stream.flush()
        os.fsync(stream.fileno())


def read_archive(path, cipher):
    if path.stat().st_size > LIMIT + len(HEADER) + 28:
        raise ValueError("Archive exceeds application limit")
    data = path.read_bytes()
    if not data.startswith(HEADER):
        raise ValueError("Wrong application or backup version")
    payload = data[len(HEADER):]
    return cipher.decrypt(payload[:12], payload[12:], HEADER)


import re
from pymongo import MongoClient
from bson import json_util

COLLECTIONS = ['users', 'customers', 'rooms', 'bookings', 'payments']
URI_NAME = "MONGODB_URI"


def database(client):
    db = client.get_default_database()
    if db.name in {"admin", "config", "local", "test"}:
        raise ValueError("Use a dedicated named application database")
    return db


def snapshot():
    with MongoClient(os.environ[URI_NAME], serverSelectionTimeoutMS=5000) as client:
        db = database(client)
        names = set(db.list_collection_names()).intersection(COLLECTIONS)
        if not names:
            raise ValueError("No application collections")
        # Replica sets provide one point-in-time view across collections.
        offline = os.environ.get("BACKUP_OFFLINE") == "1"
        data = {}
        with client.start_session(snapshot=not offline) as session:
            for name in sorted(names):
                collection = db[name]
                projection = {"pin": 0, "idProof": 0, "file": 0}
                if name == "users" and "events" not in COLLECTIONS:
                    projection["password"] = 0
                rows = list(collection.find({}, projection, session=session))
                indexes = [index for index in collection.list_indexes() if index["name"] != "_id_"]
                data[name] = {"rows": rows, "indexes": indexes}
    return json_util.dumps(data, json_options=json_util.CANONICAL_JSON_OPTIONS).encode()


def validate(raw):
    data = json_util.loads(raw)
    if not data or not set(data).issubset(COLLECTIONS):
        raise ValueError("Unexpected collection")
    for name, content in data.items():
        if not isinstance(content["indexes"], list) or not isinstance(content["rows"], list):
            raise ValueError("Invalid data")
        for row in content["rows"]:
            if name == "users" and "password" in row:
                if "events" not in COLLECTIONS or not re.fullmatch(
                    r"\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}", row["password"]
                ):
                    raise ValueError("Unexpected credential format")
            if "_id" not in row or any(field in row for field in ("pin", "idProof", "file")):
                raise ValueError("Unexpected record")
    return data


def restore(raw):
    data = validate(raw)
    with MongoClient(os.environ["RESTORE_URI"], serverSelectionTimeoutMS=5000) as client:
        db = database(client)
        if not db.name.startswith("restore_") or db.name in client.list_database_names():
            raise ValueError("A new restore_ database is required")
        for name, content in data.items():
            collection = db.create_collection(name)
            for index in content["indexes"]:
                keys = list(index["key"].items())
                options = {k: v for k, v in index.items() if k not in {"key", "ns", "v"}}
                collection.create_index(keys, **options)
            if content["rows"]:
                collection.insert_many(content["rows"])
            if collection.count_documents({}) != len(content["rows"]):
                raise ValueError("Restored record count mismatch")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["create", "verify", "restore"])
    parser.add_argument("archive", nargs="?")
    args = parser.parse_args()
    if (args.action == "create") != (args.archive is None):
        parser.error("Provide the archive path only for verify and restore")
    key = external(os.environ["BACKUP_KEY_FILE"])
    private(key)
    material = bytes.fromhex(key.read_text(encoding="ascii").strip())
    if len(material) != 32:
        raise ValueError("Expected 32 bytes")
    cipher = AESGCM(material)
    if args.action == "create":
        folder = external(os.environ["BACKUP_DIR"])
        private(folder)
        if not folder.is_dir() or key.is_relative_to(folder):
            raise ValueError("Use separate storage for the key and backups")
        raw = snapshot()
        validate(raw)
        if len(raw) > LIMIT:
            raise ValueError("Dataset too large for this tool")
        nonce = secrets.token_bytes(12)
        sealed = HEADER + nonce + cipher.encrypt(nonce, raw, HEADER)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        dest = folder / f"{PROJECT}-{stamp}-{secrets.token_hex(6)}.enc"
        write_new(dest, sealed)
        if read_archive(dest, cipher) != raw:
            raise ValueError("Read-back check failed")
        print("Encrypted and verified", dest.name)
    else:
        raw = read_archive(external(args.archive), cipher)
        validate(raw)
        if args.action == "restore":
            restore(raw)
        print(args.action.capitalize(), "complete")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # Driver errors may contain connection strings, filenames or document values.
        sys.exit("Backup operation failed. Check permissions, storage, key, archive and target. See OPERATIONS.md.")

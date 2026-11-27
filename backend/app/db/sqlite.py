"""Small SQLite access layer. One connection per request, WAL, foreign keys on."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from ..config import settings


def _connect(db_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path, timeout=10, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


def init_db(db_path: Path | None = None) -> None:
    path = db_path or settings.db_path
    path.parent.mkdir(parents=True, exist_ok=True)
    schema = (Path(__file__).resolve().parents[2] / "migrations" / "001_init.sql").read_text(encoding="utf-8")
    conn = _connect(path)
    try:
        conn.executescript(schema)
    finally:
        conn.close()


@contextmanager
def get_conn(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    path = db_path or settings.db_path
    conn = _connect(path)
    try:
        yield conn
    finally:
        conn.close()


def db_healthy(db_path: Path | None = None) -> bool:
    path = db_path or settings.db_path
    if not path.exists():
        return False
    try:
        with get_conn(path) as conn:
            row = conn.execute("SELECT COUNT(*) AS n FROM search_plans").fetchone()
        return row is not None
    except sqlite3.Error:
        return False

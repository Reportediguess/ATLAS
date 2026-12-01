"""SQLite access for the ATLAS AI demonstration backend.

A single file database is used so the project runs with no external services.
All JSON-shaped columns store compact JSON text and are decoded at the edge.
"""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from typing import Any, Iterator

from .config import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'volunteer', 'admin')),
    phone TEXT DEFAULT '',
    language TEXT DEFAULT 'en',
    home_location_id TEXT DEFAULT 'mumbai',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS volunteers (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    district TEXT DEFAULT '',
    state TEXT NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    verification TEXT NOT NULL DEFAULT 'pending',
    verification_note TEXT DEFAULT '',
    availability TEXT NOT NULL DEFAULT 'offline',
    skills TEXT NOT NULL DEFAULT '[]',
    languages TEXT NOT NULL DEFAULT '[]',
    completed_missions INTEGER DEFAULT 0,
    rating REAL,
    joined TEXT,
    response_radius_km INTEGER DEFAULT 30,
    phone_masked TEXT DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_volunteers_user ON volunteers(user_id);

CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    user_id TEXT NOT NULL,
    requester_name TEXT DEFAULT '',
    requester_email TEXT DEFAULT '',
    type TEXT DEFAULT 'General',
    severity TEXT DEFAULT 'medium',
    status TEXT DEFAULT 'open',
    need TEXT NOT NULL,
    notes TEXT DEFAULT '',
    people INTEGER DEFAULT 1,
    skills_required TEXT DEFAULT '[]',
    lat REAL,
    lon REAL,
    location_name TEXT DEFAULT '',
    district TEXT DEFAULT '',
    state TEXT DEFAULT '',
    location_precision TEXT DEFAULT 'approximate',
    contact_consent INTEGER DEFAULT 0,
    contact_phone TEXT DEFAULT '',
    source TEXT DEFAULT 'assistance',
    assigned_volunteer_id TEXT,
    assigned_volunteer_name TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    is_demo INTEGER DEFAULT 1,
    timeline TEXT NOT NULL DEFAULT '[]'
);

CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_user ON requests(user_id);

CREATE TABLE IF NOT EXISTS sos (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    hazard_type TEXT NOT NULL,
    severity TEXT DEFAULT 'high',
    people INTEGER DEFAULT 1,
    need TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    contact_name TEXT DEFAULT '',
    contact_phone TEXT DEFAULT '',
    consent_location INTEGER DEFAULT 0,
    location TEXT,
    profile_snapshot TEXT,
    status TEXT NOT NULL DEFAULT 'received',
    created_at_client TEXT NOT NULL,
    received_at TEXT NOT NULL,
    acknowledged_at TEXT,
    acknowledged_by TEXT,
    UNIQUE (client_id)
);

CREATE INDEX IF NOT EXISTS idx_sos_user ON sos(user_id);
CREATE INDEX IF NOT EXISTS idx_sos_status ON sos(status);
"""


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=15, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


def get_db() -> Iterator[sqlite3.Connection]:
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    from .seed import seed_database

    with db_session() as conn:
        conn.executescript(SCHEMA)
        count = conn.execute("SELECT COUNT(*) AS n FROM users").fetchone()["n"]
        if count == 0:
            seed_database(conn)


def row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    return dict(row) if row is not None else None


def decode_json(value: Any, fallback: Any = None) -> Any:
    if value in (None, ""):
        return fallback
    if isinstance(value, (list, dict)):
        return value
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return fallback


def encode_json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

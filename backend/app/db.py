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
    assigned_volunteer_id TEXT,
    assigned_volunteer_name TEXT,
    accepted_at TEXT,
    updated_at TEXT,
    UNIQUE (client_id)
);

CREATE INDEX IF NOT EXISTS idx_sos_user ON sos(user_id);
CREATE INDEX IF NOT EXISTS idx_sos_status ON sos(status);

/* A volunteer's response to a specific SOS. Prevents re-notifying someone who
   already declined and records the operational decision trail. */
CREATE TABLE IF NOT EXISTS sos_responses (
    sos_id TEXT NOT NULL,
    volunteer_id TEXT NOT NULL,
    action TEXT NOT NULL,
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT,
    PRIMARY KEY (sos_id, volunteer_id)
);

CREATE INDEX IF NOT EXISTS idx_sos_responses_volunteer ON sos_responses(volunteer_id);

/* In-app notifications only. No browser push, SMS, email or telephone provider
   is configured by this demonstration, so nothing here leaves the app. */
CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    volunteer_id TEXT,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    ref_type TEXT,
    ref_id TEXT,
    href TEXT,
    read_at TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(user_id, read_at);

/* Assistant usage counters. Only counts, engine and timing are stored — never
   the message text or retrieved passages. This keeps emergency content out of
   the assistant audit trail. */
CREATE TABLE IF NOT EXISTS ai_usage (
    user_id TEXT NOT NULL,
    day TEXT NOT NULL,
    requests INTEGER NOT NULL DEFAULT 0,
    tokens INTEGER NOT NULL DEFAULT 0,
    last_request_at TEXT,
    PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS ai_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    engine TEXT NOT NULL,
    model TEXT DEFAULT '',
    duration_ms INTEGER DEFAULT 0,
    ok INTEGER DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_events_user_time ON ai_events(user_id, created_at);
"""


# Columns added after the first release. SQLite cannot add a column with a
# non-constant default, so these are plain nullable TEXT columns.
SOS_MIGRATION_COLUMNS = {
    "assigned_volunteer_id": "TEXT",
    "assigned_volunteer_name": "TEXT",
    "accepted_at": "TEXT",
    "updated_at": "TEXT",
}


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
        migrate_schema(conn)
        count = conn.execute("SELECT COUNT(*) AS n FROM users").fetchone()["n"]
        if count == 0:
            seed_database(conn)


def migrate_schema(conn: sqlite3.Connection) -> None:
    """Bring an existing SQLite file forward without deleting demo data."""
    existing = {row["name"] for row in conn.execute("PRAGMA table_info(sos)").fetchall()}
    for column, kind in SOS_MIGRATION_COLUMNS.items():
        if column not in existing:
            conn.execute(f"ALTER TABLE sos ADD COLUMN {column} {kind}")
    conn.execute("UPDATE sos SET updated_at = COALESCE(updated_at, received_at)")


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

"""In-app notifications for the SOS workflow.

There is no browser-push, SMS, email or telephone provider in this project.
These records are only read by the signed-in client through polling, and every
response says so explicitly.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from ..db import db_session
from ..deps import current_user
from ..utils import iso

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _notification(row) -> dict:
    return {
        "id": row["id"],
        "kind": row["kind"],
        "title": row["title"],
        "body": row["body"],
        "refType": row["ref_type"],
        "refId": row["ref_id"],
        "href": row["href"],
        "read": bool(row["read_at"]),
        "readAt": row["read_at"],
        "createdAt": row["created_at"],
        "isDemo": True,
    }


@router.get("")
def list_notifications(
    limit: int = Query(30, ge=1, le=100),
    user: dict = Depends(current_user),
):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
            (user["id"], limit),
        ).fetchall()
        unread = conn.execute(
            "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL",
            (user["id"],),
        ).fetchone()["n"]
    return {
        "notifications": [_notification(row) for row in rows],
        "unreadCount": unread,
        "meta": {
            "isDemo": True,
            "transport": "in-app polling only",
            "notice": "No push, SMS, email or telephone notification provider is configured.",
        },
    }


@router.post("/read-all")
def read_all(user: dict = Depends(current_user)):
    now = iso()
    with db_session() as conn:
        cursor = conn.execute(
            "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL",
            (now, user["id"]),
        )
    return {"updated": cursor.rowcount, "readAt": now}


@router.post("/{notification_id}/read")
def read_notification(notification_id: str, user: dict = Depends(current_user)):
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM notifications WHERE id = ? AND user_id = ?",
            (notification_id, user["id"]),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
        if not row["read_at"]:
            conn.execute("UPDATE notifications SET read_at = ? WHERE id = ?", (iso(), row["id"]))
        updated = conn.execute("SELECT * FROM notifications WHERE id = ?", (row["id"],)).fetchone()
    return _notification(updated)

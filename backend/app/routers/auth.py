"""Authentication endpoints."""

from __future__ import annotations

import re
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from ..db import db_session
from ..deps import current_user
from ..security import create_token, hash_password, verify_password
from ..utils import iso, public_user

router = APIRouter(prefix="/auth", tags=["auth"])

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class LoginPayload(BaseModel):
    email: str = Field(min_length=3, max_length=180)
    password: str = Field(min_length=1, max_length=200)


class RegisterPayload(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=180)
    password: str = Field(min_length=8, max_length=200)
    role: str = Field(default="user", pattern="^(user|volunteer)$")
    phone: str = Field(default="", max_length=40)
    language: str = Field(default="en", pattern="^(en|hi)$")
    home_location_id: str = Field(default="mumbai", max_length=60)


def _with_volunteer(conn, row) -> dict:
    volunteer = conn.execute(
        "SELECT id, verification FROM volunteers WHERE user_id = ?",
        (row["id"],),
    ).fetchone()
    return public_user(
        row,
        volunteer["id"] if volunteer else None,
        volunteer["verification"] if volunteer else None,
    )


@router.post("/login")
def login(payload: LoginPayload):
    email = payload.email.strip().lower()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if not row or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Email or password is incorrect.",
            )
        user = _with_volunteer(conn, row)
    return {"token": create_token(user), "user": user, "demo": True}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterPayload):
    email = payload.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Enter a valid email address.")
    with db_session() as conn:
        existing = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

        user_id = f"u-{uuid.uuid4().hex[:10]}"
        conn.execute(
            """
            INSERT INTO users (id, name, email, password_hash, role, phone, language, home_location_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                payload.name.strip(),
                email,
                hash_password(payload.password),
                payload.role,
                payload.phone.strip(),
                payload.language,
                payload.home_location_id,
                iso(),
            ),
        )
        if payload.role == "volunteer":
            # Self-registration never grants operational status. The profile is
            # created as pending and unavailable until an administrator verifies
            # it, and no assignment or SOS action is possible before then.
            conn.execute(
                """
                INSERT INTO volunteers
                    (id, user_id, name, city, district, state, lat, lon, verification,
                     verification_note, availability, skills, languages, completed_missions,
                     rating, joined, response_radius_km, phone_masked)
                VALUES (?, ?, ?, '', '', '', 0, 0, 'pending',
                        'Self-registered profile awaiting administrator verification.',
                        'offline', '[]', '[]', 0, NULL, ?, 0, '')
                """,
                (
                    f"vol-{uuid.uuid4().hex[:10]}",
                    user_id,
                    payload.name.strip(),
                    iso(),
                ),
            )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        user = _with_volunteer(conn, row)
    return {"token": create_token(user), "user": user, "demo": True}


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return {"user": user}

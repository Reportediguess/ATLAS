"""Authentication dependencies and role guards."""

from __future__ import annotations

from typing import Any

import jwt
from fastapi import Depends, Header, HTTPException, status

from .db import db_session
from .security import decode_token
from .utils import public_user


def _bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return None
    return token.strip()


def current_user_optional(authorization: str | None = Header(default=None)) -> dict[str, Any] | None:
    token = _bearer(authorization)
    if not token:
        return None
    try:
        payload = decode_token(token)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Your session has expired. Please sign in again.")
    except jwt.PyJWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication token.")

    user_id = payload.get("sub")
    if not user_id:
        return None
    with db_session() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="This account no longer exists.")
        volunteer = conn.execute("SELECT id, verification FROM volunteers WHERE user_id = ?", (user_id,)).fetchone()
        return public_user(
            row,
            volunteer["id"] if volunteer else None,
            volunteer["verification"] if volunteer else None,
        )


def current_user(user: dict[str, Any] | None = Depends(current_user_optional)) -> dict[str, Any]:
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in to use this feature.")
    return user


def require_volunteer(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    if user["role"] not in {"volunteer", "admin"}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only verified volunteers can perform this action.")
    return user


def require_admin(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    if user["role"] != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrator access is required.")
    return user


def require_same_user_or_admin(user: dict[str, Any], owner_id: str) -> None:
    if user["id"] != owner_id and user["role"] != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission to change this record.")

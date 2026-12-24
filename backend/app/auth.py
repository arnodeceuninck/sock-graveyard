from datetime import datetime, timedelta, timezone
from typing import Optional
import jwt
from jwt import InvalidTokenError
from passlib.context import CryptContext
from fastapi import Depends, Header, HTTPException, Query, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import func, update
from sqlalchemy.orm import Session
from app.config import get_settings
from app.database import get_db
from app.models import User, RefreshToken
from app.logging_config import setup_logging, log_with_context
import hashlib
import secrets

settings = get_settings()
logger = setup_logging(service_name="auth", level="INFO")

# Password hashing with argon2 (includes salt automatically)
pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")

# OAuth2 scheme for token authentication
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login")

MAX_PASSWORD_LENGTH = 128

# Two tabs can refresh at the same moment. A token that was swapped this recently still works.
ROTATION_GRACE = timedelta(seconds=60)

# Checked when the email is unknown, so that response times don't reveal who has an account.
_DUMMY_HASH = pwd_context.hash(secrets.token_urlsafe(16))


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against its hash."""
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    """Hash a password with argon2 (includes salt)."""
    return pwd_context.hash(password)


def normalize_email(email: str) -> str:
    return email.strip().lower()


def find_user_by_email(db: Session, email: str) -> Optional[User]:
    """Find a user by email, ignoring case. An exact match wins."""
    email = email.strip()
    return (
        db.query(User).filter(User.email == email).first()
        or db.query(User).filter(func.lower(User.email) == email.lower()).order_by(User.id).first()
    )


def _create_token(user: User, scope: str) -> str:
    return jwt.encode(
        {
            "sub": str(user.id),
            "ver": user.token_version,
            "scope": scope,
            "exp": datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes),
        },
        settings.secret_key,
        algorithm=settings.algorithm,
    )


def _user_from_token(token: str, db: Session, scopes: tuple) -> Optional[User]:
    try:
        payload = jwt.decode(
            token,
            settings.secret_key,
            algorithms=[settings.algorithm],
            options={"require": ["exp", "sub"]},
        )
        user_id = int(payload["sub"])
    except (InvalidTokenError, ValueError):
        return None
    if payload.get("scope") not in scopes:
        return None
    user = db.query(User).filter(User.id == user_id).first()
    if user is None or payload.get("ver") != user.token_version:
        return None
    return user


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_refresh_token(db: Session, user_id: int) -> str:
    """Create a refresh token. Only its hash is stored, so a leaked database can't be used to sign in."""
    token = secrets.token_urlsafe(32)
    db.add(RefreshToken(
        user_id=user_id,
        token=_hash_token(token),
        expires_at=datetime.utcnow() + timedelta(days=settings.refresh_token_expire_days),
        revoked=False,
    ))
    db.commit()
    return token


def issue_tokens(db: Session, user: User) -> dict:
    """Everything a client needs for a session."""
    log_with_context(logger, "info", "Session issued", user_id=user.id, event="session_issued")
    return {
        "access_token": _create_token(user, "access"),
        # Image URLs carry a token, and URLs end up in logs and history. This one can only read images.
        "image_token": _create_token(user, "image"),
        "refresh_token": create_refresh_token(db, user.id),
        "token_type": "bearer",
    }


def rotate_refresh_token(db: Session, token: str) -> Optional[User]:
    """Use up a refresh token and return its user, or None if it is not valid."""
    now = datetime.utcnow()
    stored = db.query(RefreshToken).filter(RefreshToken.token == _hash_token(token)).first()
    if not stored or stored.expires_at < now:
        return None

    # One statement, so that two simultaneous requests can't both win.
    won = db.execute(
        update(RefreshToken)
        .where(RefreshToken.id == stored.id, RefreshToken.revoked == False)
        .values(revoked=True, rotated_at=now)
        .execution_options(synchronize_session=False)
    ).rowcount
    db.commit()
    db.refresh(stored)
    user = db.query(User).filter(User.id == stored.user_id).first()

    if not won:
        if stored.rotated_at is None:
            return None  # signed out
        if now - stored.rotated_at > ROTATION_GRACE:
            # An old token coming back means that someone copied it.
            log_with_context(logger, "warning", "Refresh token reused, ending all sessions", user_id=stored.user_id, event="refresh_token_reuse")
            end_all_sessions(db, user)
            return None
    return user


def revoke_refresh_token(db: Session, token: str) -> None:
    """Sign out: the token, and with it the session, is gone."""
    db.query(RefreshToken).filter(RefreshToken.token == _hash_token(token)).update(
        {"revoked": True, "rotated_at": None}
    )
    db.commit()


def end_all_sessions(db: Session, user: User) -> None:
    """Sign a user out everywhere, access tokens included."""
    db.query(RefreshToken).filter(RefreshToken.user_id == user.id).update(
        {"revoked": True, "rotated_at": None}
    )
    user.token_version += 1
    db.commit()


def authenticate_user(db: Session, email: str, password: str) -> Optional[User]:
    """Authenticate a user by email and password."""
    user = find_user_by_email(db, email)
    if len(password) > MAX_PASSWORD_LENGTH:
        reason = "password_too_long"
    elif not user or not user.hashed_password:
        verify_password(password, _DUMMY_HASH)
        reason = "oauth_user" if user else "user_not_found"
    elif not verify_password(password, user.hashed_password):
        reason = "invalid_password"
    else:
        return user
    log_with_context(logger, "warning", "Authentication failed", event="auth_failed", reason=reason)
    return None


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    """Get the current authenticated user from an access token."""
    user = _user_from_token(token, db, ("access",))
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def get_image_user(
    token: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
) -> User:
    """
    Like get_current_user, but also takes a token from the URL, because <img> tags can't send headers.
    Access tokens in the URL are still accepted for app versions that predate image tokens.
    """
    if not token and authorization and authorization.startswith("Bearer "):
        token = authorization[len("Bearer "):]
    user = _user_from_token(token, db, ("image", "access")) if token else None
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    return user

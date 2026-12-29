import logging

from fastapi import APIRouter, Depends, HTTPException
from google.auth.exceptions import GoogleAuthError, TransportError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import security
from app.config import Settings
from app.deps import CurrentUser, DbDep, SettingsDep
from app.models import User
from app.ratelimit import limit_sign_in
from app.schemas import AuthOut, DevLoginIn, GoogleLoginIn, UserOut

router = APIRouter(prefix="/api")
dev_router = APIRouter(prefix="/api")
log = logging.getLogger("hostelsplit")


def _user_out(user: User) -> UserOut:
    return UserOut(id=user.id, name=user.name, email=user.email)


def _sign_in(db: Session, settings: Settings, sub: str, email: str, name: str) -> AuthOut:
    user = db.scalar(select(User).where(User.sub == sub))
    if user is None:
        user = User(sub=sub, email=email, name=name)
        db.add(user)
        try:
            db.commit()
        except IntegrityError:  # two first sign-ins at once
            db.rollback()
            user = db.scalar(select(User).where(User.sub == sub))
    else:
        user.email, user.name = email, name
        db.commit()
    return AuthOut(token=security.create_token(user.id, settings.jwt_secret), user=_user_out(user))


@router.post("/auth/google", dependencies=[Depends(limit_sign_in)])
def google_login(body: GoogleLoginIn, db: DbDep, settings: SettingsDep) -> AuthOut:
    if not settings.google_client_id:
        raise HTTPException(503, "Google sign-in is not configured on the server.")
    try:
        claims = security.verify_google_credential(body.credential, settings.google_client_id)
    except TransportError:
        raise HTTPException(503, "Could not reach Google. Please try again.") from None
    except (ValueError, GoogleAuthError):
        log.info("Rejected a Google credential")
        raise HTTPException(401, "Google sign-in failed. Please try again.") from None
    if claims.get("email_verified") is not True:
        raise HTTPException(401, "Your Google email address is not verified.")
    email = str(claims["email"])
    name = str(claims.get("name") or email.split("@")[0]).strip()[:60] or "Member"
    return _sign_in(db, settings, str(claims["sub"]), email, name)


@dev_router.post("/auth/dev", dependencies=[Depends(limit_sign_in)])
def dev_login(body: DevLoginIn, db: DbDep, settings: SettingsDep) -> AuthOut:
    return _sign_in(db, settings, f"dev:{body.email}", body.email, body.name)


@router.get("/me")
def me(user: CurrentUser) -> UserOut:
    return _user_out(user)

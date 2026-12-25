import os

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from google.auth.transport import requests
from google.oauth2 import id_token
from google.auth.exceptions import TransportError, GoogleAuthError

router = APIRouter()


class GoogleLoginRequest(BaseModel):
    id_token: str = Field(min_length=20, max_length=7000)


@router.post("/auth/google")
def google_login(req: GoogleLoginRequest):
    client_id = os.getenv("ROZZY_GOOGLE_CLIENT_ID")

    if not client_id:
        raise HTTPException(
            status_code=503,
            detail="Google authentication is not configured",
        )

    try:
        claims = id_token.verify_oauth2_token(
            req.id_token,
            requests.Request(),
            client_id,
        )
    except TransportError:
        raise HTTPException(
            status_code=503,
            detail="Google verification unavailable",
        )
    except (ValueError, GoogleAuthError) as exc:
        reason = str(exc).lower()
        category = "other verification failure"
        if "audience" in reason:
            category = "audience mismatch"
        elif "too early" in reason:
            category = "token issued in future"
        elif "expired" in reason:
            category = "token expired"
        elif "issuer" in reason:
            category = "issuer mismatch"
        elif "signature" in reason:
            category = "signature verification failed"
        print(f"[Google Auth] Rejected: {category} ({type(exc).__name__})", flush=True)
        raise HTTPException(
            status_code=401,
            detail="Invalid Google credential",
        )

    if not claims.get("sub") or claims.get("email_verified") is not True:
        print("[Google Auth] Account verification failed", flush=True)
        raise HTTPException(
            status_code=401,
            detail="Google account is not verified",
        )

    return {
        "verified": True,
        "account_id": claims["sub"],
        "email": claims.get("email"),
        "name": claims.get("name"),
    }

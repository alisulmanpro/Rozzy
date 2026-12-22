"""Rozzy backend (v0): one job — turn a shopkeeper sentence into JSON items.

Run:  uvicorn app.main:app --reload --port 8000
Docs: http://localhost:8000/docs   (turned off when ROZZY_ENV=production)

Task 12: body limit, rate limit, security headers, request id (app/security.py), CORS allow-list,
cap on the number of items. Task 13: the same routes also live under /v1.
"""
import json
import logging
import os
import pathlib
from typing import Any
from contextlib import asynccontextmanager
from functools import lru_cache

from fastapi import APIRouter, FastAPI, Header, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from rozzy_nlu import MODEL_NAME, MODEL_VERSION, load_model, predict, sha256_of

from .observability import (EVENT_NAMES, MAX_EVENTS_PER_REQUEST, METRICS, METRICS_TOKEN, ObservabilityMiddleware,
                            clean_event, init_sentry, setup_logging)
from .sync import db as sync_db
from .sync.routes import router as sync_router
from .security import CORS_ORIGINS, SecurityMiddleware
from .google_auth import router as google_auth_router
from rozzy_nlu.urdu_normalizer import (
    normalize_urdu,
    has_unresolved_urdu,
)


DEFAULT_MODEL = pathlib.Path(__file__).resolve().parents[2] / "nlu" / "models" / MODEL_NAME
MODEL_PATH = pathlib.Path(os.getenv("ROZZY_MODEL", DEFAULT_MODEL))
PRODUCTION = os.getenv("ROZZY_ENV", "") == "production"
# a bill with more lines than this is a mistake or an attack; the rest is dropped and flagged
DEFAULT_FLAGS = {"sync": True, "voice_v2": False}
MAX_ITEMS = int(os.getenv("ROZZY_MAX_ITEMS", "30"))
# Task 18: the same sentence again (a retry, a double tap) is answered from memory. Each worker has its own cache.
PARSE_CACHE_SIZE = int(os.getenv("ROZZY_PARSE_CACHE", "512"))
_state: dict = {}
log = logging.getLogger("rozzy")
setup_logging()
init_sentry()


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not MODEL_PATH.exists():
        raise RuntimeError(f"Model not found: {MODEL_PATH}. Run `python nlu/scripts/train.py` first.")
    # load_model checks the file against <name>.sha256 and refuses a changed or half-copied model
    if os.getenv("ROZZY_AUTO_CREATE_TABLES", "1") == "1" and not PRODUCTION:
        sync_db.init_dev_database()
    _state["model"] = load_model(MODEL_PATH)
    _state["sha256"] = sha256_of(MODEL_PATH)
    yield
    _state.clear()
    _parse_frozen.cache_clear()


app = FastAPI(
    title="Rozzy API",
    version="0.2.0",
    lifespan=lifespan,
    docs_url=None if PRODUCTION else "/docs",
    redoc_url=None,
    openapi_url=None if PRODUCTION else "/openapi.json",
)
# no origins by default: the phone app is not a browser, so it does not need CORS
if CORS_ORIGINS:
    app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["GET", "POST"],
                       allow_headers=["content-type", "x-request-id"])
app.add_middleware(SecurityMiddleware)
app.add_middleware(ObservabilityMiddleware)   # outermost: sees every response, also 413 and 429

router = APIRouter()


class ParseRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000, examples=["do kilo ata 40 rupee, or chawal 40 rupe"])


def _parse_uncached(text: str) -> dict:
    normalized = normalize_urdu(text)

    if has_unresolved_urdu(normalized):
        return {
            "text": text,
            "language_guess": "Urdu",
            "language_confidence": 0.0,
            "items": [],
            "needs_review": True,
        }

    result = predict(_state["model"], normalized)
    result["text"] = text
    if len(result["items"]) > MAX_ITEMS:
        result["items"] = result["items"][:MAX_ITEMS]
        result["needs_review"] = True
        result["truncated"] = True
    return result


@lru_cache(maxsize=PARSE_CACHE_SIZE)
def _parse_frozen(text: str) -> str:
    return json.dumps(_parse_uncached(text), ensure_ascii=False)


def _parse_cached(text: str) -> dict:
    """The cache keeps JSON text, so nobody can change a cached answer by mutating what they got back."""
    if PARSE_CACHE_SIZE <= 0:
        return _parse_uncached(text)
    return json.loads(_parse_frozen(text))


@router.get("/health")
def health():
    return {"status": "ok", "model": MODEL_PATH.name, "model_version": MODEL_VERSION,
            "model_sha256": _state.get("sha256")}


@router.post("/parse")
def parse(req: ParseRequest):
    """Sentence -> items (product, qty, unit, price, price_type, price_per, unit_price, line_total, needs_review)."""
    text = req.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="text is empty")
    return _parse_cached(text)


def _flags() -> dict[str, bool]:
    """Task 20: remote feature flags (kill switches). ROZZY_FLAGS='{"sync": false}'. Only booleans, only known names."""
    flags = dict(DEFAULT_FLAGS)
    try:
        wanted = json.loads(os.getenv("ROZZY_FLAGS", "") or "{}")
    except ValueError:
        wanted = {}
    if isinstance(wanted, dict):
        for name in DEFAULT_FLAGS:
            if isinstance(wanted.get(name), bool):
                flags[name] = wanted[name]
    return flags


@router.get("/config")
def config(response: Response):
    """What the app may do right now. Read at app start; the app keeps the last answer for offline use."""
    response.headers["Cache-Control"] = "public, max-age=60"
    return {"flags": _flags()}


class EventsRequest(BaseModel):
    events: list[Any] = Field(max_length=MAX_EVENTS_PER_REQUEST)


@router.post("/events", status_code=202)
def events(req: EventsRequest):
    """Privacy-safe app events (docs/MONITORING.md): known names, small props, no text. Counted for /metrics."""
    accepted = 0
    for raw in req.events:
        clean = clean_event(raw)
        if clean is None:
            continue
        name, props = clean
        METRICS.event(name, str(props.get("outcome", "")))
        log.info("app_event", extra={"fields": {"event": name, "props": props}})
        accepted += 1
    return {"accepted": accepted, "ignored": len(req.events) - accepted}


@router.get("/ready")
def ready():
    """Is the model loaded? (/health only says the process is alive.)"""
    if "model" not in _state:
        raise HTTPException(status_code=503, detail="model not loaded")
    return {"status": "ready"}


@router.get("/metrics")
def metrics(authorization: str = Header(default="")):
    # In production the numbers need ROZZY_METRICS_TOKEN; with no token set the endpoint does not exist.
    if PRODUCTION and (not METRICS_TOKEN or authorization != f"Bearer {METRICS_TOKEN}"):
        raise HTTPException(status_code=404)
    if METRICS_TOKEN and authorization != f"Bearer {METRICS_TOKEN}":
        raise HTTPException(status_code=401)
    return Response(METRICS.render(), media_type="text/plain; version=0.0.4")


# the old paths stay, the app moves to /v1
app.include_router(router)
app.include_router(router, prefix="/v1")
app.include_router(sync_router, prefix="/v1")

app.include_router(google_auth_router, prefix="/v1")

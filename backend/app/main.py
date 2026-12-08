"""Rozzy backend (v0): one job — turn a shopkeeper sentence into JSON items.

Run:  uvicorn app.main:app --reload --port 8000
Docs: http://localhost:8000/docs   (turned off when ROZZY_ENV=production)

Task 12: body limit, rate limit, security headers, request id (app/security.py), CORS allow-list,
cap on the number of items. Task 13: the same routes also live under /v1.
"""
import logging
import os
import pathlib
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from rozzy_nlu import MODEL_NAME, MODEL_VERSION, load_model, predict, sha256_of

from .security import CORS_ORIGINS, SecurityMiddleware

DEFAULT_MODEL = pathlib.Path(__file__).resolve().parents[2] / "nlu" / "models" / MODEL_NAME
MODEL_PATH = pathlib.Path(os.getenv("ROZZY_MODEL", DEFAULT_MODEL))
PRODUCTION = os.getenv("ROZZY_ENV", "") == "production"
# a bill with more lines than this is a mistake or an attack; the rest is dropped and flagged
MAX_ITEMS = int(os.getenv("ROZZY_MAX_ITEMS", "30"))
_state: dict = {}
log = logging.getLogger("rozzy")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not MODEL_PATH.exists():
        raise RuntimeError(f"Model not found: {MODEL_PATH}. Run `python nlu/scripts/train.py` first.")
    # load_model checks the file against <name>.sha256 and refuses a changed or half-copied model
    _state["model"] = load_model(MODEL_PATH)
    _state["sha256"] = sha256_of(MODEL_PATH)
    yield
    _state.clear()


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

router = APIRouter()


class ParseRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000, examples=["do kilo ata 40 rupee, or chawal 40 rupe"])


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
    result = predict(_state["model"], text)
    if len(result["items"]) > MAX_ITEMS:
        result["items"] = result["items"][:MAX_ITEMS]
        result["needs_review"] = True
        result["truncated"] = True
    return result


# the old paths stay, the app moves to /v1
app.include_router(router)
app.include_router(router, prefix="/v1")

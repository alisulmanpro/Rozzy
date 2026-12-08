"""Task 17: /v1/sync/* and /v1/training/samples. Every call except `register` needs the shop token."""
import re
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from . import service
from .db import SessionLocal

router = APIRouter()
ID = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def current_shop(authorization: str = Header(default=""), db: Session = Depends(get_db)):
    token = authorization[7:] if authorization.startswith("Bearer ") else ""
    shop = service.shop_for_token(db, token)
    if shop is None:
        raise HTTPException(status_code=401, detail="invalid shop token")
    return shop


class RegisterRequest(BaseModel):
    shop_id: str
    name: str = Field(min_length=1, max_length=200)


class Record(BaseModel):
    entity: str
    id: str
    updated_at: str = Field(min_length=10, max_length=40)
    data: dict[str, Any]


class PushRequest(BaseModel):
    records: list[Record] = Field(max_length=service.MAX_PUSH)


@router.post("/sync/register", status_code=201)
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    if not ID.match(req.shop_id):
        raise HTTPException(status_code=422, detail="bad shop id")
    token = service.register_shop(db, req.shop_id, req.name.strip())
    if token is None:
        raise HTTPException(status_code=409, detail="shop already registered")
    return {"shop_id": req.shop_id, "token": token}


@router.get("/sync/shop")
def shop_info(shop=Depends(current_shop)):
    return {"shop_id": shop.id, "name": shop.name}


@router.post("/sync/push")
def push(req: PushRequest, shop=Depends(current_shop), db: Session = Depends(get_db)):
    for r in req.records:
        if r.entity not in service.ENTITIES:
            raise HTTPException(status_code=422, detail=f"unknown entity {r.entity}")
        if not ID.match(r.id):
            raise HTTPException(status_code=422, detail="bad record id")
        if len(str(r.data)) > service.MAX_PAYLOAD_BYTES:
            raise HTTPException(status_code=413, detail="record too large")
    return service.push(db, shop.id, [r.model_dump() for r in req.records])


@router.get("/sync/pull")
def pull(since: int = Query(0, ge=0), limit: int = Query(100, ge=1, le=200), shop=Depends(current_shop),
         db: Session = Depends(get_db)):
    return service.pull(db, shop.id, since, limit)


@router.delete("/sync/shop", status_code=204)
def delete_cloud_copy(shop=Depends(current_shop), db: Session = Depends(get_db)):
    service.delete_shop(db, shop.id)


class SampleRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    final_items: list[dict[str, Any]] = Field(max_length=30)


@router.post("/training/samples", status_code=202)
def training_sample(req: SampleRequest, _shop=Depends(current_shop), db: Session = Depends(get_db)):
    """Only a registered shop can send one, but the sample is stored without the shop id."""
    service.add_training_sample(db, req.text, req.final_items)
    return {"stored": True}

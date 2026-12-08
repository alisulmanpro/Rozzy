"""Task 17: sync rules. See docs/SYNC.md.

- bills, bill_items (inside the bill), ledger, bill_payments, stock_movements: append-only. A second copy is ignored,
  so pushing the same thing twice is safe. The only change allowed is a bill going finalized -> cancelled.
- products, customers: last write wins by `updated_at` (an older edit never overwrites a newer one).
- Stock is never overwritten: it is rebuilt on every phone from the stock_movements.
"""
import hashlib
import json
import secrets
from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .db import Shop, SyncRecord, TrainingSample

APPEND_ONLY = {"bill", "customer_ledger", "bill_payment", "stock_movement"}
LAST_WRITE_WINS = {"product", "customer"}
ENTITIES = APPEND_ONLY | LAST_WRITE_WINS
MAX_PUSH = 100
MAX_PAYLOAD_BYTES = 64_000


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def register_shop(db: Session, shop_id: str, name: str):
    """Returns the shop token, or None when the shop already exists (join it with its token instead)."""
    if db.get(Shop, shop_id) is not None:
        return None
    token = secrets.token_urlsafe(32)
    db.add(Shop(id=shop_id, name=name, token_hash=hash_token(token), created_at=now_iso()))
    db.commit()
    return token


def shop_for_token(db: Session, token: str):
    if not token:
        return None
    return db.scalar(select(Shop).where(Shop.token_hash == hash_token(token)))


def _replace(db, shop_id, rec, existing):
    if existing is not None:
        db.delete(existing)
        db.flush()                       # the new row gets a new, higher seq
    db.add(SyncRecord(shop_id=shop_id, entity=rec["entity"], entity_id=rec["id"], updated_at=rec["updated_at"],
                      payload=json.dumps(rec["data"], separators=(",", ":"))))


def push(db: Session, shop_id: str, records: list) -> dict:
    """Applies records in order. Returns how many were stored and how many were ignored as already known/older."""
    stored = ignored = 0
    for rec in records:
        existing = db.scalar(select(SyncRecord).where(
            SyncRecord.shop_id == shop_id, SyncRecord.entity == rec["entity"], SyncRecord.entity_id == rec["id"]))
        if existing is None:
            _replace(db, shop_id, rec, None)
            stored += 1
        elif rec["entity"] in LAST_WRITE_WINS:
            if rec["updated_at"] > existing.updated_at:
                _replace(db, shop_id, rec, existing)
                stored += 1
            else:
                ignored += 1
        elif rec["entity"] == "bill":
            old = json.loads(existing.payload)
            if rec["data"].get("bill_status") == "cancelled" and old.get("bill_status") != "cancelled":
                _replace(db, shop_id, rec, existing)
                stored += 1
            else:
                ignored += 1
        else:
            ignored += 1                 # append-only: the same id again changes nothing
    db.commit()
    return {"stored": stored, "ignored": ignored}


def pull(db: Session, shop_id: str, since: int, limit: int) -> dict:
    rows = db.scalars(select(SyncRecord).where(SyncRecord.shop_id == shop_id, SyncRecord.seq > since)
                      .order_by(SyncRecord.seq).limit(limit + 1)).all()
    more = len(rows) > limit
    rows = rows[:limit]
    return {
        "records": [{"seq": r.seq, "entity": r.entity, "id": r.entity_id, "updated_at": r.updated_at,
                     "data": json.loads(r.payload)} for r in rows],
        "next": rows[-1].seq if rows else since,
        "more": more,
    }


def add_training_sample(db: Session, text: str, final_items: list):
    db.add(TrainingSample(created_at=now_iso(), text=text, final_items=json.dumps(final_items, separators=(",", ":"))))
    db.commit()


def delete_shop(db: Session, shop_id: str):
    """Forget a shop's cloud copy (used when the shopkeeper turns cloud backup off and asks to delete it)."""
    db.execute(delete(SyncRecord).where(SyncRecord.shop_id == shop_id))
    db.execute(delete(Shop).where(Shop.id == shop_id))
    db.commit()

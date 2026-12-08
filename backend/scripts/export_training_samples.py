"""Task 17 (data flywheel): export the consented voice samples to a CSV for REVIEW.

    cd backend && python scripts/export_training_samples.py samples_for_review.csv

The CSV is not training data yet. A person must read each row, fix the tags/items, and only then add it to
nlu/data (see docs/NLU.md). The samples hold no shop id, name or phone number (scrubbed on the phone).
"""
import csv
import json
import sys

from sqlalchemy import select

sys.path.insert(0, ".")
from app.sync.db import SessionLocal, TrainingSample  # noqa: E402


def main(out_path):
    with SessionLocal() as db, open(out_path, "w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["id", "created_at", "text", "final_items_json", "reviewed"])
        n = 0
        for s in db.scalars(select(TrainingSample).order_by(TrainingSample.id)):
            writer.writerow([s.id, s.created_at, s.text, json.dumps(json.loads(s.final_items), ensure_ascii=False), ""])
            n += 1
    print(f"{n} samples written to {out_path}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "samples_for_review.csv")

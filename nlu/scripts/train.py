"""Train and save the model.   python scripts/train.py
Reads data/Train.csv and saves models/rozzy_nlu_v3.joblib, its .sha256 and its .metrics.json
(synthetic Test.csv, the dev set and Test_human.csv). Change MODEL_VERSION in model.py for a new version."""
import argparse, json, pathlib, sys
from rozzy_nlu import MODEL_NAME, load_rows, save_model, train

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from evaluate import DEFAULT_SETS, report  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[1]
p = argparse.ArgumentParser()
p.add_argument("--train", default=str(ROOT / "data" / "Train.csv"))
p.add_argument("--out", default=str(ROOT / "models" / MODEL_NAME))
p.add_argument("--tag-rows", type=int, default=12000, help="rows used for the tagger (RAM limit)")
a = p.parse_args()

rows = load_rows(a.train)
model = train(rows, tag_rows=a.tag_rows)
out = pathlib.Path(a.out)
out.parent.mkdir(exist_ok=True)
digest = save_model(model, out)
print("saved:", out, "sha256:", digest)
metrics = {"model": out.name, "sha256": digest, "train_file": pathlib.Path(a.train).name, "train_rows": len(rows),
           "tag_rows": a.tag_rows, "sets": report(model, DEFAULT_SETS, show=3)}
out.with_name(out.stem + ".metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")

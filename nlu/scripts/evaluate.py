"""Evaluate the saved model on CSV files and print a per-field report.

    python scripts/evaluate.py                          # synthetic Test.csv + dev set + Test_human.csv
    python scripts/evaluate.py data/Test_human.csv      # one file
    python scripts/evaluate.py --write                  # also update models/<model>.metrics.json

Test_human.csv is written by people (Ali and shopkeepers). Never train on it."""
import argparse, json, pathlib
from rozzy_nlu import MODEL_NAME, evaluate, load_model, load_rows, sha256_of

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
MODEL = ROOT / "models" / MODEL_NAME
# name in the report -> file. "dev_claude" is written by Claude, NOT by shopkeepers: a sanity check, not real accuracy.
DEFAULT_SETS = {"synthetic_test": DATA / "Test.csv", "dev_claude": DATA / "Test_dev_claude.csv",
                "human": DATA / "Test_human.csv"}


def report(model, sets, show=5):
    out = {}
    for name, path in sets.items():
        rows = load_rows(path) if path.exists() else []
        if not rows:
            print(f"== {name}: {path.name} has no sentences yet ==")
            out[name] = {"file": path.name, "sentences": 0}
            continue
        print(f"== {name}: {path.name} ==")
        rep = evaluate(model, rows, show=show)
        for w in rep.pop("wrong"):
            print("  wrong:", w["text"])
        out[name] = {"file": path.name, **rep}
    return out


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("files", nargs="*")
    p.add_argument("--model", default=str(MODEL))
    p.add_argument("--write", action="store_true", help="write the report to <model>.metrics.json")
    a = p.parse_args()
    sets = {pathlib.Path(f).stem: pathlib.Path(f) for f in a.files} or DEFAULT_SETS
    model_path = pathlib.Path(a.model)
    res = report(load_model(model_path), sets)
    if a.write:
        metrics = {"model": model_path.name, "sha256": sha256_of(model_path), "sets": res}
        path = model_path.with_name(model_path.stem + ".metrics.json")
        path.write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
        print("wrote", path)

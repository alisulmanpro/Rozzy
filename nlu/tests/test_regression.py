"""Task 19: the NLU model must not get worse. Fails if accuracy drops under the saved baseline.

Baseline = models/rozzy_nlu_v3.metrics.json (written by scripts/evaluate.py --write).
A new model that is really better: run evaluate.py --write and commit the new numbers.
The human set (Test_human.csv) is skipped while it is empty; once Ali and the shopkeepers fill it,
it is checked against its own baseline (when saved) or against HUMAN_FLOOR."""
import json
import pathlib

import pytest
from rozzy_nlu import MODEL_NAME, evaluate, load_model, load_rows

ROOT = pathlib.Path(__file__).resolve().parents[1]
MODEL = ROOT / "models" / MODEL_NAME
METRICS = MODEL.with_name(MODEL.stem + ".metrics.json")
DATA = ROOT / "data"
MARGIN = 0.005          # a little slack for tiny, harmless changes
HUMAN_FLOOR = 0.80      # until a human baseline is saved: real-world sentence accuracy must stay above this
KEYS = ("sentence_exact", "item_exact")

pytestmark = pytest.mark.skipif(not MODEL.exists() or not METRICS.exists(), reason="model or metrics file missing")


@pytest.fixture(scope="module")
def model():
    return load_model(MODEL)


@pytest.fixture(scope="module")
def baseline():
    return json.loads(METRICS.read_text(encoding="utf-8"))["sets"]


@pytest.mark.parametrize("name,file", [("synthetic_test", "Test.csv"), ("dev_claude", "Test_dev_claude.csv")])
def test_not_worse_than_baseline(model, baseline, name, file):
    rows = load_rows(DATA / file)
    rep = evaluate(model, rows, show=0)
    for key in KEYS:
        assert rep[key] >= baseline[name][key] - MARGIN, f"{name} {key}: {rep[key]} < baseline {baseline[name][key]}"
    for field, value in baseline[name]["per_field"].items():
        assert rep["per_field"][field] >= value - MARGIN, f"{name} field {field} dropped"


def test_human_set(model, baseline):
    path = DATA / "Test_human.csv"
    rows = load_rows(path) if path.exists() else []
    if not rows:
        pytest.skip("Test_human.csv is still empty (Task 5: Ali and the shopkeepers write it)")
    rep = evaluate(model, rows, show=0)
    saved = baseline.get("human", {}).get("sentence_exact")
    floor = (saved - MARGIN) if saved else HUMAN_FLOOR
    assert rep["sentence_exact"] >= floor, f"human sentence_exact {rep['sentence_exact']} < {floor}"

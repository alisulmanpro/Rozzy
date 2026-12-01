"""The NLU and the app share one product list: catalogue/products.json (Task 3, bug B2)."""
import json
import pathlib

import pytest
from rozzy_nlu import load_model, predict
from rozzy_nlu.data_gen import UNIT_CHOICES
from rozzy_nlu.products import CATALOGUE, CATALOGUE_PATH, CATEGORY, PA_EXTRA, PRODUCTS

MODEL = pathlib.Path(__file__).resolve().parents[1] / "models" / "rozzy_nlu_model.joblib"
needs_model = pytest.mark.skipif(not MODEL.exists(), reason="model file missing: run scripts/train.py")

# how the shopkeeper says the product's own unit
UNIT_WORD = {"kg": "kilo", "litre": "litre", "dozen": "dozen", "piece": "piece", "packet": "packet",
             "gram": "gram", "pao": "pao"}


def test_nlu_reads_the_repo_catalogue():
    assert CATALOGUE_PATH.name == "products.json" and CATALOGUE_PATH.parent.name == "catalogue"
    ids = [p["id"] for p in json.loads(CATALOGUE_PATH.read_text(encoding="utf-8"))["products"]]
    assert list(PRODUCTS) == ids
    assert len(ids) == 55


def test_every_category_has_unit_rules():
    assert {CATEGORY[p] for p in PRODUCTS} <= set(UNIT_CHOICES)


def test_punjabi_spellings_only_for_catalogue_products():
    assert set(PA_EXTRA) <= set(PRODUCTS)


@needs_model
def test_model_knows_exactly_the_catalogue_products():
    """No product only the NLU knows, none only the app knows (the old 39 vs 37 mismatch)."""
    model = load_model(MODEL)
    assert set(model["prod"].classes_) == set(PRODUCTS)


@needs_model
@pytest.mark.parametrize("entry", CATALOGUE, ids=[p["id"] for p in CATALOGUE])
def test_every_spelling_gives_the_right_product(entry):
    model = load_model(MODEL)
    word = UNIT_WORD[entry["unit"]]
    for spelling in entry["spellings"] + entry.get("paSpellings", []):
        item = predict(model, f"do {word} {spelling}")["items"][0]
        assert (spelling, item["product"]) == (spelling, entry["id"])
        assert item["surface"] == spelling

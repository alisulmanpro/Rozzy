import pathlib
import pytest
from rozzy_nlu import load_model, predict

MODEL = pathlib.Path(__file__).resolve().parents[1] / "models" / "rozzy_nlu_model.joblib"
pytestmark = pytest.mark.skipif(not MODEL.exists(), reason="model file missing: run scripts/train.py")


@pytest.fixture(scope="module")
def model():
    return load_model(MODEL)


def test_basic_urdu(model):
    r = predict(model, "do kilo ata 40 rupee, or chawal 40 rupe")
    a, c = r["items"]
    assert (a["product"], a["qty"], a["unit"], a["price"]) == ("ata", 2, "kg", 40)
    assert (c["product"], c["qty"], c["price"]) == ("chawal", None, 40)


def test_dozen_rate(model):
    it = predict(model, "2 ande 120 rupe dargen k hisab se")["items"][0]
    assert it["product"] == "anday" and it["line_total"] == 20.0


def test_punjabi_fraction_rate(model):
    it = predict(model, "sawa kilo chai patti 600 rupaye kilo de hisab naal")["items"][0]
    assert it["product"] == "chai_patti" and it["qty"] == 1.25 and it["line_total"] == 750.0


def test_unknown_product_is_flagged_and_keeps_what_was_said(model):
    r = predict(model, "do kilo gajar")
    assert r["needs_review"] is True
    it = r["items"][0]
    assert it["product"] == "unknown" and it["surface"] == "gajar" and it["needs_review"] is True


def test_surface_is_what_the_shopkeeper_said(model):
    it = predict(model, "sawa kilo chai patti 600 rupaye kilo de hisab naal")["items"][0]
    assert it["surface"] == "chai patti"


def test_low_confidence_guess_is_flagged(model):
    # "chapati" is not a product; the model's nearest guess is weak, so the app must ask
    it = predict(model, "ek kilo chapati 30 rupay")["items"][0]
    assert it["confidence"] < 0.9 and it["needs_review"] is True


def test_catalogue_products_are_known_now(model):
    for sentence, product in [("50 rupee ki ilachi", "ilachi"), ("do kilo lal mirch", "lal_mirch"),
                              ("do kilo hari mirch", "hari_mirch")]:
        it = predict(model, sentence)["items"][0]
        assert it["product"] == product and it["needs_review"] is False


def test_a_name_that_is_in_the_catalogue_is_never_asked_about(model):
    # "ata" is a part of "makki ka ata", which used to pull its score down to 0.87 and ask "Kya aap ka matlab Ata hai?"
    # for the most common word in a kiryana shop. Every spelling in catalogue/products.json is certain.
    from rozzy_nlu.products import PRODUCTS

    for sentence in ["do kilo ata", "ek kilo ata aur do kilo cheeni", "ata 40 rupay kilo"]:
        for it in predict(model, sentence)["items"]:
            assert it["needs_review"] is False and it["confidence"] >= 0.9, sentence

    for product, spellings in PRODUCTS.items():
        for spelling in spellings:
            for sentence in (f"do kilo {spelling}", f"{spelling} do kilo 40 rupay"):
                items = predict(model, sentence)["items"]
                assert items and items[0]["product"] == product and items[0]["needs_review"] is False, sentence


def test_a_word_that_is_not_in_the_catalogue_is_still_asked_about(model):
    # the exact-name rule must not hide weak guesses
    it = predict(model, "do kilo tarbooz")["items"][0]
    assert it["needs_review"] is True and it["confidence"] < 0.9

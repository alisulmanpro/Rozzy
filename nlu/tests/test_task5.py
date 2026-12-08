"""Task 5: D1 rule, items without "aur", ASR noise in the data, model versioning."""
import csv
import json
import pathlib
import random

import pytest
from rozzy_nlu import MODEL_NAME, ModelChecksumError, load_model, load_rows, predict, save_model, sha256_of
from rozzy_nlu.data_gen import asr_noise, asr_spelling, make_row
from rozzy_nlu.model import ALL_SPELLINGS
from rozzy_nlu.vocab import assemble, split_items, split_names, tokenize

ROOT = pathlib.Path(__file__).resolve().parents[1]
MODEL = ROOT / "models" / MODEL_NAME
needs_model = pytest.mark.skipif(not MODEL.exists(), reason="model file missing: run scripts/train.py")


def sure(name):
    return name.replace(" ", "_"), 1.0


# ---------- D1: "ki" with a quantity is the rate, without a quantity the total ----------

def test_d1_rule_in_code_not_only_in_the_model():
    toks = tokenize("3 kilo atta 100 rupee ki")
    tags = ["QTY", "UNIT", "PROD_B", "PRICE", "CUR", "TOTAL_MARK"]
    it = assemble(toks, tags, sure)[0]
    assert (it["price_type"], it["price_per"]) == ("per_unit", "kg")

    toks = tokenize("50 rupee ki ilachi")
    it = assemble(toks, ["PRICE", "CUR", "TOTAL_MARK", "PROD_B"], sure)[0]
    assert (it["price_type"], it["price_per"]) == ("total", None)


@needs_model
@pytest.mark.parametrize("text,product,total", [
    ("3 kilo atta 100 rupee ki", "ata", 300.0),
    ("do kilo cheeni 150 rupay ki", "cheeni", 300.0),
    ("do kilo aata sau rupaye da", "ata", 200.0),
    ("2 kilo chawal 250 ka", "chawal", 500.0),
    ("50 rupee ki ilachi", "ilachi", 50.0),
    ("sau rupaye da dhania", "dhania", 100.0),
    ("20 rupay ki hari mirch", "hari_mirch", 20.0),
])
def test_d1_with_the_model(text, product, total):
    it = predict(load_model(MODEL), text)["items"][0]
    assert (it["product"], it["line_total"]) == (product, total)


# ---------- B7: items without "aur" or a comma ----------

def test_split_names_cuts_only_into_known_names():
    known = {"ata", "chawal", "cheeni", "basmati chawal", "basmati", "hari mirch"}
    assert split_names(["ata", "chawal", "cheeni"], known) == [["ata"], ["chawal"], ["cheeni"]]
    assert split_names(["basmati", "chawal"], known) is None          # one product, not two
    assert split_names(["hari", "mirch"], known) is None
    assert split_names(["ata", "gajar"], known) is None                # unknown word: leave it to the classifier


def test_a_repeated_slot_starts_a_new_item():
    tags = ["QTY", "UNIT", "PROD_B", "QTY", "UNIT", "PROD_B"]          # 2 kilo ata 3 kilo cheeni
    assert split_items(range(6), tags) == [[0, 1, 2], [3, 4, 5]]
    tags = ["PROD_B", "PRICE", "CUR", "PROD_B", "PRICE", "CUR"]       # ata 40 rupay cheeni 50 rupay
    assert split_items(range(6), tags) == [[0, 1, 2], [3, 4, 5]]
    tags = ["PROD_B", "PRICE", "QTY", "UNIT", "PROD_B"]                # ata 40 2 kilo cheeni
    assert split_items(range(5), tags) == [[0, 1], [2, 3, 4]]
    tags = ["PRICE", "PRICE", "QTY", "UNIT", "PROD_B"]                 # do sau 2 kilo ata (one item)
    assert split_items(range(5), tags) == [[0, 1, 2, 3, 4]]


def test_one_product_span_with_three_names_gives_three_items():
    toks = tokenize("2 kilo ata chawal cheeni")
    tags = ["QTY", "UNIT", "PROD_B", "PROD_I", "PROD_I"]
    items = assemble(toks, tags, sure, ALL_SPELLINGS)
    assert [(i["product"], i["qty"]) for i in items] == [("ata", 2), ("chawal", None), ("cheeni", None)]


@needs_model
@pytest.mark.parametrize("text,want", [
    ("ata chawal cheeni", [("ata", None), ("chawal", None), ("cheeni", None)]),
    ("2 kilo ata 3 kilo cheeni", [("ata", 2), ("cheeni", 3)]),
    ("ek kilo cheeni do kilo ata ek litre doodh", [("cheeni", 1), ("ata", 2), ("doodh", 1)]),
    ("ata 40 rupay cheeni 50 rupay", [("ata", None), ("cheeni", None)]),
    ("ek toothpaste ek toothbrush", [("toothpaste", 1), ("toothbrush", 1)]),
    ("basmati chawal do kilo", [("basmati_chawal", 2)]),
])
def test_items_without_aur(text, want):
    items = predict(load_model(MODEL), text)["items"]
    assert [(i["product"], i["qty"]) for i in items] == want


# ---------- generated data ----------

def test_generated_rows_are_consistent():
    rng = random.Random(5)
    for i in range(3000):
        _, _, text, items, n, tags = make_row(rng, f"X{i}", 0.5)
        assert len(tokenize(text)) == len(tags.split()), text
        assert len(items.split(" ; ")) == n
        # D1 in the labels: a TOTAL_MARK item with a quantity is never labelled "total"
        for cell in items.split(" ; "):
            p, q, u, pr, pt, pp = [c.strip() for c in cell.split("|")]
            if pt == "total":
                assert q == "-", text


def test_data_has_the_new_patterns():
    rng = random.Random(9)
    rows = [make_row(rng, f"X{i}", 0.5) for i in range(4000)]
    no_aur = [r for r in rows if r[4] > 1 and "CONJ" not in r[5]]
    d1 = [r for r in rows if "per_unit" in r[3] and "TOTAL_MARK" in r[5]]
    assert len(no_aur) > 200 and len(d1) > 200


def test_asr_noise_keeps_tags_in_line():
    rng = random.Random(1)
    seg = [("bhai", "FILL"), ("2", "QTY"), ("kilo", "UNIT"), ("cheeni", "PROD_B"), ("40", "PRICE"), ("rupay", "CUR"),
           ("kilo", "PER_UNIT"), ("k", "PER_MARK"), ("hisab", "PER_MARK"), ("se", "PER_MARK")]
    for _ in range(200):
        out = asr_noise(seg, rng)
        assert all(g != "FILL" for _, g in out)
        assert [g for _, g in out if g in ("QTY", "UNIT", "PROD_B", "PRICE")] == ["QTY", "UNIT", "PROD_B", "PRICE"]
    assert {asr_spelling("cheeni", random.Random(s)) for s in range(30)} >= {"chini"}


def test_human_test_set_is_never_in_training():
    train = {r["text"] for r in load_rows(ROOT / "data" / "Train_sample.csv")}
    for name in ("Test_human.csv", "Test_dev_claude.csv"):
        rows = load_rows(ROOT / "data" / name)
        assert not train & {r["text"] for r in rows}, name


# ---------- model file: version, checksum, metrics ----------

@needs_model
def test_model_has_checksum_and_metrics():
    digest = (MODEL.parent / (MODEL.name + ".sha256")).read_text().split()[0]
    assert digest == sha256_of(MODEL)
    metrics = json.loads((MODEL.parent / (MODEL.stem + ".metrics.json")).read_text())
    assert metrics["model"] == MODEL.name and metrics["sha256"] == digest
    assert {"synthetic_test", "dev_claude", "human"} <= set(metrics["sets"])
    assert set(metrics["sets"]["synthetic_test"]["per_field"]) == {
        "product", "qty", "unit", "price", "price_type", "price_per"}


def test_a_changed_model_file_does_not_load(tmp_path):
    path = tmp_path / "m.joblib"
    save_model({"x": 1}, path)
    assert load_model(path) == {"x": 1}
    path.write_bytes(path.read_bytes() + b"0")
    with pytest.raises(ModelChecksumError):
        load_model(path)
    (tmp_path / "m.joblib.sha256").unlink()
    with pytest.raises(ModelChecksumError):
        load_model(path)

"""Product catalogue for the NLU, read from the repo's single source of truth: catalogue/products.json.

The app (mobile/) is built from the same file, so both sides always know the same products.
To add or change a product: edit catalogue/products.json (see catalogue/README.md), then
regenerate the data and retrain (docs/NLU.md).

Set ROZZY_CATALOGUE to read a different file (tests do this).
"""
import json
import os
import pathlib

CATALOGUE_PATH = pathlib.Path(
    os.getenv("ROZZY_CATALOGUE", pathlib.Path(__file__).resolve().parents[3] / "catalogue" / "products.json")
)


def load_catalogue(path=CATALOGUE_PATH):
    with open(path, encoding="utf-8") as f:
        return json.load(f)["products"]


CATALOGUE = load_catalogue()

# id -> Roman Urdu spellings (what the shopkeeper may say)
PRODUCTS = {p["id"]: list(p["spellings"]) for p in CATALOGUE}
# id -> extra Roman Punjabi spellings. NOTE: a STARTER list, needs review by a native Punjabi speaker.
PA_EXTRA = {p["id"]: list(p["paSpellings"]) for p in CATALOGUE if p.get("paSpellings")}
# id -> category (decides which units the data generator uses for it)
CATEGORY = {p["id"]: p["category"] for p in CATALOGUE}
# id -> unit meant when the shopkeeper says "2 ande" (no unit). The app unit names match the NLU ones here.
SPOKEN_UNIT = {p["id"]: p["spokenUnit"] for p in CATALOGUE if p.get("spokenUnit")}
# products measured in litres (their "base unit" is L, not kg)
LIQUIDS = {p["id"] for p in CATALOGUE if p["category"] in ("liquid", "bottle")}
DOZEN_PRODUCTS = {p["id"] for p in CATALOGUE if p["category"] == "dozen"}

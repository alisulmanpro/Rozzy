"""Task 14: the phone's offline parser (mobile/src/domain/offline) must agree with vocab.py.

The same cases run in mobile/tests/offlineParser.test.ts. There the phone's rule tagger reads the text; here the
tags from the fixture go through the server's own assemble() + add_calculations(). Same tags in, same items out."""
import json
import pathlib

import pytest
from rozzy_nlu.model import ALL_SPELLINGS, EXACT_SPELLING
from rozzy_nlu.vocab import add_calculations, assemble, tokenize

CASES = json.loads((pathlib.Path(__file__).parent / "fixtures" / "offline_cases.json").read_text(encoding="utf-8"))["cases"]
FIELDS = ["product", "qty", "unit", "price", "price_type", "price_per", "line_total"]


def product_fn(surface):
    return (EXACT_SPELLING[surface], 1.0) if surface in EXACT_SPELLING else ("unknown", 0.0)


@pytest.mark.parametrize("case", CASES, ids=[c["text"] for c in CASES])
def test_same_items_as_the_phone(case):
    toks = tokenize(case["text"])
    tags = case["tags"].split()
    assert len(toks) == len(tags)
    got = [add_calculations(i) for i in assemble(toks, tags, product_fn, ALL_SPELLINGS)]
    assert [{f: i[f] for f in FIELDS} for i in got] == case["items"]

"""Task 19: contract test. The same JSON file is checked on both sides.
Here: the live backend must still answer exactly like the file.
Mobile: tests/apiContract.test.ts checks the same file with the zod schema the app uses.
If the backend changes its answer on purpose: regenerate nlu/tests/fixtures/api_contract.json (see docs/TESTING.md)."""
import json
import pathlib

FIXTURE = pathlib.Path(__file__).resolve().parents[2] / "nlu" / "tests" / "fixtures" / "api_contract.json"
CASES = json.loads(FIXTURE.read_text(encoding="utf-8"))["cases"]


def test_parse_answers_match_the_shared_fixture(client):
    for case in CASES:
        r = client.post("/v1/parse", json=case["request"])
        assert r.status_code == 200
        assert r.json() == case["response"], case["request"]["text"]


def test_parse_answer_has_the_fields_the_app_reads(client):
    r = client.post("/v1/parse", json={"text": "do kilo ata 40 rupe"}).json()
    assert {"text", "language_guess", "language_confidence", "items", "needs_review"} <= set(r)
    assert {"product", "qty", "unit", "price", "price_type", "price_per", "line_total", "confidence",
            "needs_review"} <= set(r["items"][0])

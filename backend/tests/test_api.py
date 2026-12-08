from fastapi.testclient import TestClient
from app.main import app


def test_health_and_parse():
    with TestClient(app) as c:
        h = c.get("/health").json()
        assert h["status"] == "ok" and h["model"] == "rozzy_nlu_v3.joblib" and len(h["model_sha256"]) == 64
        r = c.post("/parse", json={"text": "10 kilo ata 160 rupee kilo k hisab se"})
        assert r.status_code == 200
        item = r.json()["items"][0]
        assert item["product"] == "ata" and item["line_total"] == 1600.0


def test_empty_text_rejected():
    with TestClient(app) as c:
        assert c.post("/parse", json={"text": ""}).status_code == 422


def test_d1_quantity_with_ki_is_the_rate():
    with TestClient(app) as c:
        item = c.post("/parse", json={"text": "3 kilo atta 100 rupee ki"}).json()["items"][0]
        assert (item["price_type"], item["price_per"], item["line_total"]) == ("per_unit", "kg", 300.0)

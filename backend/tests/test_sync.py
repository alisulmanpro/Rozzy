"""Task 17: sync API rules (docs/SYNC.md) on a throw-away SQLite database."""
import os

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def api(tmp_path, monkeypatch):
    from app.sync import db as sdb, routes
    # TEST_DATABASE_URL=postgresql+psycopg://... runs the same tests on a real PostgreSQL (docs/LOAD.md)
    engine = sdb.make_engine(os.getenv("TEST_DATABASE_URL") or f"sqlite:///{tmp_path}/t.db")
    sdb.Base.metadata.drop_all(engine)
    sdb.Base.metadata.create_all(engine)
    monkeypatch.setattr(routes, "SessionLocal", sdb.sessionmaker(bind=engine, expire_on_commit=False))
    from app.main import app
    with TestClient(app) as c:
        yield c


SHOP = "shop-aaaa-0001"


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def register(api, shop=SHOP):
    r = api.post("/v1/sync/register", json={"shop_id": shop, "name": "Ali Store"})
    assert r.status_code == 201
    return r.json()["token"]


def rec(entity, id_, updated="2026-12-08T10:00:00.000Z", **data):
    return {"entity": entity, "id": id_, "updated_at": updated, "data": data}


def test_register_once_and_token_needed(api):
    token = register(api)
    assert api.post("/v1/sync/register", json={"shop_id": SHOP, "name": "x"}).status_code == 409
    assert api.get("/v1/sync/shop", headers=auth(token)).json() == {"shop_id": SHOP, "name": "Ali Store"}
    assert api.get("/v1/sync/shop").status_code == 401
    assert api.get("/v1/sync/pull", headers=auth("wrong")).status_code == 401


def test_push_same_thing_twice_stores_once(api):
    t = register(api)
    bill = rec("bill", "bill-0000001", bill_status="finalized", total_paisa=1000)
    assert api.post("/v1/sync/push", headers=auth(t), json={"records": [bill]}).json() == {"stored": 1, "ignored": 0}
    assert api.post("/v1/sync/push", headers=auth(t), json={"records": [bill]}).json() == {"stored": 0, "ignored": 1}
    pulled = api.get("/v1/sync/pull?since=0", headers=auth(t)).json()
    assert [r["id"] for r in pulled["records"]] == ["bill-0000001"]


def test_two_shops_never_see_each_other(api):
    a, b = register(api, "shop-aaaa-0001"), register(api, "shop-bbbb-0002")
    api.post("/v1/sync/push", headers=auth(a), json={"records": [rec("product", "prod-00000001", name="Ata")]})
    assert api.get("/v1/sync/pull", headers=auth(b)).json()["records"] == []
    assert len(api.get("/v1/sync/pull", headers=auth(a)).json()["records"]) == 1


def test_last_write_wins_for_products_but_old_edit_does_not_win(api):
    t = register(api)
    push = lambda r: api.post("/v1/sync/push", headers=auth(t), json={"records": [r]}).json()
    push(rec("product", "prod-00000001", "2026-12-08T10:00:00Z", name="Ata", price_paisa=4000))
    assert push(rec("product", "prod-00000001", "2026-12-08T11:00:00Z", name="Ata", price_paisa=4500))["stored"] == 1
    assert push(rec("product", "prod-00000001", "2026-12-08T09:00:00Z", name="Ata", price_paisa=1))["ignored"] == 1
    rows = api.get("/v1/sync/pull", headers=auth(t)).json()["records"]
    assert len(rows) == 1 and rows[0]["data"]["price_paisa"] == 4500


def test_bill_can_only_go_to_cancelled_once(api):
    t = register(api)
    push = lambda r: api.post("/v1/sync/push", headers=auth(t), json={"records": [r]}).json()
    push(rec("bill", "bill-0000001", bill_status="finalized"))
    assert push(rec("bill", "bill-0000001", bill_status="cancelled"))["stored"] == 1
    assert push(rec("bill", "bill-0000001", bill_status="finalized"))["ignored"] == 1
    assert api.get("/v1/sync/pull", headers=auth(t)).json()["records"][0]["data"]["bill_status"] == "cancelled"


def test_ledger_entries_are_append_only(api):
    t = register(api)
    push = lambda r: api.post("/v1/sync/push", headers=auth(t), json={"records": [r]}).json()
    push(rec("customer_ledger", "ledger-000001", amount_paisa=500))
    assert push(rec("customer_ledger", "ledger-000001", amount_paisa=999))["ignored"] == 1


def test_pull_pages_and_cursor(api):
    t = register(api)
    api.post("/v1/sync/push", headers=auth(t), json={"records": [rec("product", f"prod-{i:08d}", name=str(i)) for i in range(5)]})
    first = api.get("/v1/sync/pull?since=0&limit=2", headers=auth(t)).json()
    assert len(first["records"]) == 2 and first["more"] is True
    second = api.get(f"/v1/sync/pull?since={first['next']}&limit=10", headers=auth(t)).json()
    assert len(second["records"]) == 3 and second["more"] is False
    assert api.get(f"/v1/sync/pull?since={second['next']}", headers=auth(t)).json()["records"] == []


def test_edit_moves_a_record_to_the_end_so_every_device_sees_it(api):
    t = register(api)
    api.post("/v1/sync/push", headers=auth(t), json={"records": [rec("product", "prod-00000001", "2026-12-08T10:00:00Z", name="A")]})
    cursor = api.get("/v1/sync/pull", headers=auth(t)).json()["next"]
    api.post("/v1/sync/push", headers=auth(t), json={"records": [rec("product", "prod-00000001", "2026-12-08T12:00:00Z", name="B")]})
    after = api.get(f"/v1/sync/pull?since={cursor}", headers=auth(t)).json()["records"]
    assert [r["data"]["name"] for r in after] == ["B"]


def test_bad_input_is_refused(api):
    t = register(api)
    bad_entity = {"records": [rec("hacker", "prod-00000001")]}
    assert api.post("/v1/sync/push", headers=auth(t), json=bad_entity).status_code == 422
    assert api.post("/v1/sync/push", headers=auth(t), json={"records": [rec("product", "a b")]}).status_code == 422
    too_many = {"records": [rec("product", f"prod-{i:08d}") for i in range(101)]}
    assert api.post("/v1/sync/push", headers=auth(t), json=too_many).status_code == 422
    assert api.post("/v1/sync/register", json={"shop_id": "x", "name": "n"}).status_code == 422


def test_100_records_fit_in_one_push_and_delete_forgets_the_shop(api):
    t = register(api)
    recs = [rec("product", f"prod-{i:08d}", name="x" * 200) for i in range(100)]
    assert api.post("/v1/sync/push", headers=auth(t), json={"records": recs}).json()["stored"] == 100
    assert api.delete("/v1/sync/shop", headers=auth(t)).status_code == 204
    assert api.get("/v1/sync/shop", headers=auth(t)).status_code == 401


def test_training_samples_need_a_shop_and_store_no_shop_id(api):
    t = register(api)
    body = {"text": "do kilo ata 40 rupee", "final_items": [{"product": "ata", "qty": 2}]}
    assert api.post("/v1/training/samples", json=body).status_code == 401
    assert api.post("/v1/training/samples", headers=auth(t), json=body).status_code == 202
    from app.sync import db as sdb
    assert "shop_id" not in sdb.TrainingSample.__table__.columns


def test_alembic_migration_builds_the_same_tables_as_the_models(tmp_path):
    import os, subprocess, sys, sqlite3
    url = f"sqlite:///{tmp_path}/m.db"
    backend = os.path.dirname(os.path.dirname(__file__))
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=backend, check=True,
                   env={**os.environ, "ROZZY_DATABASE_URL": url})
    names = {r[0] for r in sqlite3.connect(tmp_path / "m.db").execute("select name from sqlite_master where type='table'")}
    from app.sync.db import Base
    assert set(Base.metadata.tables) <= names
    subprocess.run([sys.executable, "-m", "alembic", "downgrade", "base"], cwd=backend, check=True,
                   env={**os.environ, "ROZZY_DATABASE_URL": url})

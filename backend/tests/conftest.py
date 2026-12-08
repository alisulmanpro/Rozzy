import os

# the shared app is hit by many tests in one minute; the rate-limit tests build their own limiter
os.environ.setdefault("ROZZY_RATE_LIMIT", "100000")
# the app's own dev database goes to a temp file, never into the repo
import tempfile

os.environ.setdefault("ROZZY_DATABASE_URL", f"sqlite:///{tempfile.gettempdir()}/rozzy_test_app.db")

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client():
    from app.main import app
    with TestClient(app) as c:
        yield c

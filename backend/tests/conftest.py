import os

# the shared app is hit by many tests in one minute; the rate-limit tests build their own limiter
os.environ.setdefault("ROZZY_RATE_LIMIT", "100000")

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client():
    from app.main import app
    with TestClient(app) as c:
        yield c

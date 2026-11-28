from fastapi.testclient import TestClient

from mds_intelligence.main import app


def test_live() -> None:
    res = TestClient(app).get("/health/live")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["service"] == "mds-intelligence"

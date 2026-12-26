"""The website on this computer."""
import pytest
from fastapi.testclient import TestClient

from sky.app import app

page = TestClient(app, base_url="http://127.0.0.1:4350")


def test_page_and_sky_load():
    assert "Someone Else's Sky" in page.get("/").text
    assert len(page.get("/data/sky.bin").content) == 427667 * 32


def test_other_websites_are_kept_out():
    assert page.post("/api/crew", json={}, headers={"origin": "https://evil.example"}).status_code == 403
    assert page.get("/", headers={"host": "evil.example"}).status_code == 403


@pytest.mark.parametrize("path", ["/data/..%2f.env", "/.env", "/data/raw", "/data/worlds.json"])
def test_private_files_stay_private(path):
    assert page.get(path).status_code == 404


def test_far_away_numbers():
    near, far = page.get("/api/far?ly=5&size=6").json(), page.get("/api/far?ly=300&size=6").json()
    assert near["brightness"] < far["brightness"] and near["reach"] > far["reach"]
    assert page.get("/api/far?ly=-9&size=99999").status_code == 200


def test_crew_checks_what_you_send():
    assert page.post("/api/crew", json={"star": "x", "ly": 1, "size": 6}).status_code == 422

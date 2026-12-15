import os
from pathlib import Path

import pytest

os.environ["CAREFLOW_DB"] = str(Path(__file__).with_name("test_careflow.db"))

from app import DATABASE, app, init_db  # noqa: E402


@pytest.fixture(autouse=True)
def reset_database():
    if DATABASE.exists():
        DATABASE.unlink()
    app.config.update(TESTING=True)
    with app.app_context():
        init_db()
    yield


@pytest.fixture
def client():
    return app.test_client()


def test_list_patients(client):
    response = client.get("/api/patients")

    assert response.status_code == 200
    body = response.get_json()
    assert body["items"]
    assert body["items"][0]["identification"] == "P-1001"
    assert body["items"][0]["version"] == 1


def test_list_patients_supports_filter_sort_and_pagination(client):
    active = client.get("/api/patients", query_string={
        "search": "",
        "status": "active",
        "sort": "name",
        "order": "asc",
        "page": "1",
    })
    assert active.status_code == 200
    active_body = active.get_json()
    assert active_body["totalPages"] >= 2
    assert len(active_body["items"]) == 10

    second_page = client.get("/api/patients", query_string={
        "status": "active",
        "sort": "name",
        "order": "asc",
        "page": "2",
    })
    assert second_page.status_code == 200
    assert len(second_page.get_json()["items"]) > 0

    search = client.get("/api/patients", query_string={"search": "Ada"})
    assert search.status_code == 200
    assert search.get_json()["items"][0]["name"] == "Ada Lovelace"


def test_status_update_uses_expected_version(client):
    success = client.patch(
        "/api/patients/1/status",
        json={"status": "critical", "expectedVersion": 1},
    )

    assert success.status_code == 200
    assert success.get_json()["status"] == "critical"
    assert success.get_json()["version"] == 2

    conflict = client.patch(
        "/api/patients/1/status",
        json={"status": "inactive", "expectedVersion": 1},
    )

    assert conflict.status_code == 409
    body = conflict.get_json()
    assert body["latestPatient"]["version"] == 2


def test_create_appointment_validation_and_idempotency(client):
    invalid = client.post(
        "/api/appointments",
        json={
            "patientId": 999,
            "date": "2020-01-01",
            "time": "bad",
            "appointmentType": "Unknown",
        },
    )
    assert invalid.status_code == 422
    assert "patientId" in invalid.get_json()["errors"]

    payload = {
        "patientId": 1,
        "date": "2030-01-10",
        "time": "10:30",
        "reason": "Check-up",
        "appointmentType": "Consultation",
        "notes": "Bring records",
        "optionalInformation": "",
    }
    first = client.post(
        "/api/appointments",
        headers={"Idempotency-Key": "appointment-test-key"},
        json=payload,
    )
    second = client.post(
        "/api/appointments",
        headers={"Idempotency-Key": "appointment-test-key"},
        json=payload,
    )

    assert first.status_code == 201
    assert second.status_code == 201
    assert first.get_json()["id"] == second.get_json()["id"]

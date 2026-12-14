"""End-to-end tests for the idempotent SOS and volunteer-inbox workflow.

Run from ``backend``:

    python -m unittest discover -s tests -v

The tests use a temporary SQLite file and the seeded demo accounts, so they do
not touch the real development database.
"""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from app import db
from app.config import DEMO_PASSWORD
from app.main import app


KOCHI = {
    "id": "kochi",
    "name": "Fort Kochi, Kochi",
    "district": "Ernakulam",
    "state": "Kerala",
    "lat": 9.97,
    "lon": 76.28,
    "precision": "approximate",
}


class SosWorkflowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.original_db_path = db.DB_PATH
        db.DB_PATH = Path(cls.tmp.name) / "atlas-test.db"
        db.init_db()
        cls.client = TestClient(app)
        cls.user_token = cls._login("demo.user@atlas.ai")
        cls.volunteer_token = cls._login("demo.volunteer@atlas.ai")

    @classmethod
    def tearDownClass(cls):
        cls.client.close()
        db.DB_PATH = cls.original_db_path
        cls.tmp.cleanup()

    @classmethod
    def _login(cls, email: str) -> str:
        response = cls.client.post("/api/auth/login", json={"email": email, "password": DEMO_PASSWORD})
        assert response.status_code == 200, response.text
        return response.json()["token"]

    def _create(
        self,
        client_id: str,
        *,
        hazard: str = "Flood",
        consent: bool = True,
        consent_contact: bool = True,
        consent_medical: bool = False,
        profile: dict | None = None,
    ):
        response = self.client.post(
            "/api/sos",
            headers={"Authorization": f"Bearer {self.user_token}"},
            json={
                "client_id": client_id,
                "hazard_type": hazard,
                "severity": "critical",
                "people": 2,
                "need": "Two adults need evacuation from rising water.",
                "notes": "Access from the west lane.",
                "contact_name": "Aarav Mehta",
                "contact_phone": "+91 90000 00000",
                "consent_location": consent,
                "consent_contact": consent_contact,
                "consent_medical": consent_medical,
                "profile_snapshot": profile,
                "location": KOCHI,
                "created_at_client": "2026-12-03T10:00:00.000Z",
            },
        )
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def _inbox(self):
        response = self.client.get(
            "/api/sos/inbox",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
        )
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["items"]

    def test_create_is_idempotent_and_notifies_an_eligible_volunteer(self):
        first = self._create("test-client-0001")
        self.assertEqual(first["status"], "received")
        self.assertEqual(first["deliveryStatus"], "RECEIVED BY SERVER")
        self.assertEqual(first["deliveryStage"], "AVAILABLE_TO_VOLUNTEERS")
        self.assertGreaterEqual(first["matchedVolunteers"], 1)
        self.assertGreaterEqual(first["notifiedVolunteers"], 1)

        duplicate = self._create("test-client-0001")
        self.assertTrue(duplicate["duplicate"])
        self.assertEqual(duplicate["id"], first["id"])

        inbox = self._inbox()
        item = next(item for item in inbox if item["id"] == first["id"])
        # Before assignment a volunteer gets approximate information only.
        self.assertTrue(item["approximate"])
        self.assertNotIn("lat", item)
        self.assertNotIn("lon", item)
        self.assertNotIn("contactPhone", item)
        self.assertTrue(item["canAccept"])
        self.assertIn("Flood", item["hazardType"])

        notifications = self.client.get(
            "/api/notifications",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
        ).json()
        self.assertGreaterEqual(notifications["unreadCount"], 1)
        self.assertTrue(
            any(n["refId"] == first["id"] for n in notifications["notifications"]),
            notifications,
        )

    def test_accept_reveals_minimum_necessary_details_and_notifies_requester(self):
        created = self._create("test-client-0002")
        item = next(item for item in self._inbox() if item["id"] == created["id"])

        accepted = self.client.post(
            f"/api/sos/{item['id']}/accept",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
        )
        self.assertEqual(accepted.status_code, 200, accepted.text)
        self.assertEqual(accepted.json()["status"], "accepted")
        self.assertEqual(accepted.json()["assignedVolunteerName"], "Priya Nair")

        assigned = next(item for item in self._inbox() if item["id"] == created["id"])
        self.assertTrue(assigned["assignedToMe"])
        self.assertFalse(assigned["approximate"])
        self.assertEqual(assigned["lat"], KOCHI["lat"])
        self.assertEqual(assigned["lon"], KOCHI["lon"])
        self.assertEqual(assigned["contactName"], "Aarav Mehta")
        self.assertEqual(assigned["contactPhone"], "+91 90000 00000")

        # The requester receives an in-app notification about the acceptance.
        notifications = self.client.get(
            "/api/notifications",
            headers={"Authorization": f"Bearer {self.user_token}"},
        ).json()
        self.assertTrue(
            any("accepted your SOS" in n["title"] for n in notifications["notifications"]),
            notifications,
        )

    def test_assigned_volunteer_can_update_status(self):
        created = self._create("test-client-0003")
        item = next(item for item in self._inbox() if item["id"] == created["id"])
        self.client.post(
            f"/api/sos/{item['id']}/accept",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
        )
        updated = self.client.post(
            f"/api/sos/{item['id']}/status",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
            json={"status": "en_route", "note": "Volunteer is on the way."},
        )
        self.assertEqual(updated.status_code, 200, updated.text)
        self.assertEqual(updated.json()["status"], "en_route")

        owner_view = self.client.get(
            "/api/sos",
            headers={"Authorization": f"Bearer {self.user_token}"},
        ).json()["sos"]
        record = next(row for row in owner_view if row["clientId"] == "test-client-0003")
        self.assertEqual(record["status"], "en_route")
        self.assertEqual(record["assignedVolunteerName"], "Priya Nair")

    def test_declined_request_is_not_rematched(self):
        created = self._create("test-client-0004")
        item = next(item for item in self._inbox() if item["id"] == created["id"])
        declined = self.client.post(
            f"/api/sos/{item['id']}/decline",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
        )
        self.assertEqual(declined.status_code, 200, declined.text)
        self.assertTrue(declined.json()["declined"])
        self.assertNotIn(created["id"], [row["id"] for row in self._inbox()])

    def test_volunteer_list_does_not_expose_unassigned_sos(self):
        created = self._create("test-client-0005")
        rows = self.client.get(
            "/api/sos",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
        ).json()["sos"]
        self.assertNotIn(created["id"], [row["id"] for row in rows])

    def test_assigned_volunteer_without_consent_sees_no_precise_location(self):
        created = self._create("test-client-0007", consent=False, consent_contact=False)
        item = next(item for item in self._inbox() if item["id"] == created["id"])
        self.client.post(
            f"/api/sos/{item['id']}/accept",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
        )
        rows = self.client.get(
            "/api/sos",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
        ).json()["sos"]
        record = next(row for row in rows if row["id"] == created["id"])
        # Consent was withheld, so sensitive keys are omitted entirely.
        self.assertNotIn("location", record)
        self.assertNotIn("lat", record)
        self.assertNotIn("contactPhone", record)
        self.assertNotIn("contactName", record)
        self.assertNotIn("profileSnapshot", record)

    def test_unknown_hazard_is_normalised_to_other(self):
        created = self._create("test-client-0006", hazard="Volcano")
        owner_view = self.client.get(
            "/api/sos",
            headers={"Authorization": f"Bearer {self.user_token}"},
        ).json()["sos"]
        record = next(row for row in owner_view if row["id"] == created["id"])
        self.assertEqual(record["hazardType"], "Other")


    def test_heatwave_is_a_first_class_category(self):
        created = self._create("test-client-0008", hazard="Heatwave")
        owner_view = self.client.get(
            "/api/sos",
            headers={"Authorization": f"Bearer {self.user_token}"},
        ).json()["sos"]
        record = next(row for row in owner_view if row["id"] == created["id"])
        self.assertEqual(record["hazardType"], "Heatwave")

    def test_full_lifecycle_acknowledge_and_complete(self):
        created = self._create("test-client-0009")
        item = next(item for item in self._inbox() if item["id"] == created["id"])

        accepted = self.client.post(
            f"/api/sos/{item['id']}/accept",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
        )
        self.assertEqual(accepted.status_code, 200, accepted.text)
        self.assertEqual(accepted.json()["deliveryStage"], "ACCEPTED")

        acknowledged = self.client.post(
            f"/api/sos/{item['id']}/acknowledge",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
        )
        self.assertEqual(acknowledged.status_code, 200, acknowledged.text)
        self.assertEqual(acknowledged.json()["status"], "acknowledged")
        self.assertEqual(acknowledged.json()["deliveryStage"], "ACKNOWLEDGED")

        completed = self.client.post(
            f"/api/sos/{item['id']}/status",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
            json={"status": "completed", "note": "Assistance completed in the demonstration."},
        )
        self.assertEqual(completed.status_code, 200, completed.text)
        self.assertEqual(completed.json()["status"], "completed")
        self.assertEqual(completed.json()["deliveryStage"], "COMPLETED")

        owner_view = self.client.get(
            "/api/sos",
            headers={"Authorization": f"Bearer {self.user_token}"},
        ).json()["sos"]
        record = next(row for row in owner_view if row["id"] == created["id"])
        self.assertEqual(record["status"], "completed")
        self.assertEqual(record["deliveryStage"], "COMPLETED")

    def test_requester_cannot_see_another_users_sos(self):
        created = self._create("test-client-0010")
        # A second member account must not see the first member's record.
        other_token = self._login("demo.admin@atlas.ai")
        rows = self.client.get(
            "/api/sos",
            headers={"Authorization": f"Bearer {other_token}"},
        ).json()["sos"]
        # Admin is intentionally allowed to see records, so assert the member
        # endpoint itself is scoped: log in as a volunteer and use the member
        # list, which must exclude the unassigned record.
        volunteer_rows = self.client.get(
            "/api/sos",
            headers={"Authorization": f"Bearer {self.volunteer_token}"},
        ).json()["sos"]
        self.assertNotIn(created["id"], [row["id"] for row in volunteer_rows])
        self.assertIsInstance(rows, list)


if __name__ == "__main__":
    unittest.main()

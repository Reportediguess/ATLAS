"""Backend authorization and privacy tests for SOS and emergency requests.

All accounts and records are fictional and are created in a temporary SQLite
file. Every negative test asserts that the sensitive *keys are absent from the
actual HTTP response body* — not merely hidden by the React client.

Run from ``backend``:

    python -m unittest discover -s tests -v
"""

from __future__ import annotations

import json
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

PROFILE = {
    "bloodGroup": "O+",
    "allergies": "Penicillin",
    "conditions": "Asthma",
    "medications": "Inhaler",
    "emergencyContactName": "Meera Mehta",
    "emergencyContactPhone": "+91 98888 77777",
}

PHONE = "+91 90000 00000"
SENSITIVE_KEYS = ("profileSnapshot", "contactPhone", "contactName", "lat", "lon", "requesterEmail")


class SecurityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.original_db_path = db.DB_PATH
        db.DB_PATH = Path(cls.tmp.name) / "atlas-security.db"
        db.init_db()
        cls.client = TestClient(app)

        cls.admin_token = cls._login("demo.admin@atlas.ai")
        cls.user_a_token = cls._login("demo.user@atlas.ai")
        cls.vol_a_token = cls._login("demo.volunteer@atlas.ai")

        cls.user_b_token, user_b = cls._register("user.b@atlas.ai", "user")
        cls.vol_b_token, vol_b = cls._register("vol.b@atlas.ai", "volunteer")
        cls.pending_token, pending = cls._register("vol.pending@atlas.ai", "volunteer")

        cls.user_b_id = user_b["id"]
        cls.vol_b_id = vol_b["volunteerId"]
        cls.pending_id = pending["volunteerId"]

        # Simulate an administrator approving Volunteer B for operational work.
        with db.db_session() as conn:
            conn.execute(
                """
                UPDATE volunteers
                SET verification = 'verified', availability = 'available',
                    city = 'Kochi', district = 'Ernakulam', state = 'Kerala',
                    lat = 9.98, lon = 76.28, skills = ?, response_radius_km = 60
                WHERE id = ?
                """,
                (db.encode_json(["Flood Response", "First Aid", "Medical Support"]), cls.vol_b_id),
            )

    @classmethod
    def tearDownClass(cls):
        cls.client.close()
        db.DB_PATH = cls.original_db_path
        cls.tmp.cleanup()

    # -- helpers -----------------------------------------------------------

    @classmethod
    def _login(cls, email: str) -> str:
        response = cls.client.post("/api/auth/login", json={"email": email, "password": DEMO_PASSWORD})
        assert response.status_code == 200, response.text
        return response.json()["token"]

    @classmethod
    def _register(cls, email: str, role: str) -> tuple[str, dict]:
        response = cls.client.post(
            "/api/auth/register",
            json={
                "name": f"Test {role} {email.split('@')[0]}",
                "email": email,
                "password": "SecurityTest#2026",
                "role": role,
            },
        )
        assert response.status_code == 201, response.text
        body = response.json()
        return body["token"], body["user"]

    @staticmethod
    def _headers(token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    def _sos(
        self,
        client_id: str,
        *,
        token: str | None = None,
        location_consent: bool = True,
        contact_consent: bool = False,
        medical_consent: bool = False,
        profile: dict | None = None,
    ) -> dict:
        response = self.client.post(
            "/api/sos",
            headers=self._headers(token or self.user_a_token),
            json={
                "client_id": client_id,
                "hazard_type": "Flood",
                "severity": "high",
                "people": 2,
                "need": "Two adults need evacuation from rising water.",
                "notes": "Access from the west lane.",
                "contact_name": "Aarav Mehta",
                "contact_phone": PHONE,
                "consent_location": location_consent,
                "consent_contact": contact_consent,
                "consent_medical": medical_consent,
                "location": KOCHI,
                "profile_snapshot": profile,
                "created_at_client": "2026-12-10T10:00:00.000Z",
            },
        )
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def _request(self, *, token: str | None = None, contact_consent: bool = True) -> dict:
        response = self.client.post(
            "/api/requests",
            headers=self._headers(token or self.user_a_token),
            json={
                "type": "Flood",
                "severity": "high",
                "need": "Need help moving an elderly resident to higher ground.",
                "people": 1,
                "locationName": "Fort Kochi, Kochi",
                "district": "Ernakulam",
                "state": "Kerala",
                "lat": 9.97,
                "lon": 76.28,
                "locationPrecision": "exact",
                "contactConsent": contact_consent,
                "contactPhone": PHONE,
            },
        )
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def _inbox(self, token: str) -> list[dict]:
        response = self.client.get("/api/sos/inbox", headers=self._headers(token))
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["items"]

    def _assert_no_sensitive(self, payload: dict, *, keys=SENSITIVE_KEYS):
        for key in keys:
            self.assertNotIn(key, payload, f"{key} must not be present: {payload}")

    def _accept(self, sos_id: str, token: str):
        return self.client.post(f"/api/sos/{sos_id}/accept", headers=self._headers(token))

    # -- TEST 1 ------------------------------------------------------------

    def test_01_user_a_cannot_access_user_b_full_sos_profile(self):
        created = self._sos(
            "sec-userb-0001",
            token=self.user_b_token,
            location_consent=True,
            contact_consent=True,
            medical_consent=True,
            profile=PROFILE,
        )
        response = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.user_a_token))
        self.assertEqual(response.status_code, 403, response.text)
        self._assert_no_sensitive(response.json())

        listed = self.client.get("/api/sos", headers=self._headers(self.user_a_token)).json()["sos"]
        self.assertNotIn(created["id"], [row["id"] for row in listed])

    # -- TEST 2 ------------------------------------------------------------

    def test_02_unassigned_volunteer_cannot_read_private_sos_profile(self):
        created = self._sos(
            "sec-unassigned-0002",
            location_consent=True,
            contact_consent=True,
            medical_consent=True,
            profile=PROFILE,
        )
        response = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.vol_a_token))
        self.assertEqual(response.status_code, 403, response.text)
        self._assert_no_sensitive(response.json())

        item = next(i for i in self._inbox(self.vol_a_token) if i["id"] == created["id"])
        self.assertTrue(item["approximate"])
        self._assert_no_sensitive(item)

    # -- TEST 3 ------------------------------------------------------------

    def test_03_assigned_volunteer_needs_medical_consent(self):
        created = self._sos(
            "sec-medical-0003",
            location_consent=True,
            contact_consent=True,
            medical_consent=False,
            profile=PROFILE,
        )
        self.assertEqual(self._accept(created["id"], self.vol_a_token).status_code, 200)

        body = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.vol_a_token)).json()
        self.assertNotIn("profileSnapshot", body)
        item = next(i for i in self._inbox(self.vol_a_token) if i["id"] == created["id"])
        self.assertNotIn("profileSnapshot", item)

        granted = self.client.post(
            f"/api/sos/{created['id']}/consent",
            headers=self._headers(self.user_a_token),
            json={"medical": True},
        )
        self.assertEqual(granted.status_code, 200, granted.text)
        body = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.vol_a_token)).json()
        self.assertEqual(body["profileSnapshot"]["bloodGroup"], "O+")
        # Contact consent was granted separately, so the emergency contact is
        # present too; without it those sub-fields are stripped (test 4).
        self.assertEqual(body["profileSnapshot"]["emergencyContactPhone"], PROFILE["emergencyContactPhone"])

    # -- TEST 4 ------------------------------------------------------------

    def test_04_assigned_volunteer_needs_contact_consent(self):
        created = self._sos(
            "sec-contact-0004",
            location_consent=True,
            contact_consent=False,
            medical_consent=True,
            profile=PROFILE,
        )
        self.assertEqual(self._accept(created["id"], self.vol_a_token).status_code, 200)

        body = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.vol_a_token)).json()
        self.assertNotIn("contactPhone", body)
        self.assertNotIn("contactName", body)
        # Medical consent exists, but emergency-contact sub-fields are contact
        # data and must still be stripped.
        self.assertNotIn("emergencyContactName", body["profileSnapshot"])
        self.assertNotIn("emergencyContactPhone", body["profileSnapshot"])

        self.client.post(
            f"/api/sos/{created['id']}/consent",
            headers=self._headers(self.user_a_token),
            json={"contact": True},
        )
        body = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.vol_a_token)).json()
        self.assertEqual(body["contactPhone"], PHONE)
        self.assertEqual(body["profileSnapshot"]["emergencyContactName"], PROFILE["emergencyContactName"])

    # -- TEST 5 ------------------------------------------------------------

    def test_05_assigned_volunteer_needs_location_consent(self):
        created = self._sos(
            "sec-location-0005",
            location_consent=False,
            contact_consent=True,
            medical_consent=False,
        )
        self.assertEqual(self._accept(created["id"], self.vol_a_token).status_code, 200)

        body = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.vol_a_token)).json()
        self.assertNotIn("lat", body)
        self.assertNotIn("lon", body)
        self.assertNotIn("location", body)
        self.assertTrue(body["approximate"])

        item = next(i for i in self._inbox(self.vol_a_token) if i["id"] == created["id"])
        self.assertTrue(item["approximate"])
        self.assertNotIn("lat", item)
        self.assertNotIn("lon", item)

    # -- TEST 6 ------------------------------------------------------------

    def test_06_volunteer_cannot_touch_another_volunteers_request(self):
        request = self._request()
        accepted = self.client.patch(
            f"/api/requests/{request['id']}",
            headers=self._headers(self.vol_a_token),
            json={"status": "accepted", "assignedVolunteerId": "vol-priya"},
        )
        self.assertEqual(accepted.status_code, 200, accepted.text)
        self.assertEqual(accepted.json()["assignedVolunteerName"], "Priya Nair")

        read = self.client.get(f"/api/requests/{request['id']}", headers=self._headers(self.vol_b_token))
        self.assertEqual(read.status_code, 403, read.text)
        self._assert_no_sensitive(read.json(), keys=("requesterEmail", "contactPhone", "lat", "lon"))

        update = self.client.patch(
            f"/api/requests/{request['id']}",
            headers=self._headers(self.vol_b_token),
            json={"status": "completed"},
        )
        self.assertEqual(update.status_code, 403, update.text)

        steal = self.client.patch(
            f"/api/requests/{request['id']}",
            headers=self._headers(self.vol_b_token),
            json={"status": "accepted", "assignedVolunteerId": self.vol_b_id},
        )
        self.assertEqual(steal.status_code, 403, steal.text)

        sos = self._sos(
            "sec-steal-sos-0006",
            contact_consent=True,
            medical_consent=True,
            profile=PROFILE,
        )
        self.assertEqual(self._accept(sos["id"], self.vol_a_token).status_code, 200)
        taken = self._accept(sos["id"], self.vol_b_token)
        self.assertEqual(taken.status_code, 403, taken.text)
        self.assertNotIn(PHONE, taken.text)
        self.assertNotIn("Penicillin", taken.text)

    # -- TEST 7 ------------------------------------------------------------

    def test_07_unverified_volunteer_cannot_act(self):
        created = self._sos("sec-pending-0007")
        self.assertEqual(self._accept(created["id"], self.pending_token).status_code, 403)

        inbox = self.client.get("/api/sos/inbox", headers=self._headers(self.pending_token))
        self.assertEqual(inbox.status_code, 403, inbox.text)

        request = self._request()
        response = self.client.patch(
            f"/api/requests/{request['id']}",
            headers=self._headers(self.pending_token),
            json={"status": "accepted", "assignedVolunteerId": self.pending_id},
        )
        self.assertEqual(response.status_code, 403, response.text)

    # -- TEST 8 ------------------------------------------------------------

    def test_08_changing_sos_id_cannot_bypass_authorization(self):
        created_a = self._sos("sec-idor-a-0008")
        created_b = self._sos("sec-idor-b-0008", token=self.user_b_token)

        self.assertEqual(
            self.client.get(f"/api/sos/{created_b['id']}", headers=self._headers(self.user_a_token)).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(f"/api/sos/{created_a['id']}", headers=self._headers(self.vol_b_token)).status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/api/sos/sos-does-not-exist", headers=self._headers(self.user_a_token)).status_code,
            404,
        )

    # -- TEST 9 ------------------------------------------------------------

    def test_09_revoking_consent_removes_access_immediately(self):
        created = self._sos(
            "sec-revoke-0009",
            location_consent=True,
            contact_consent=True,
            medical_consent=True,
            profile=PROFILE,
        )
        self.assertEqual(self._accept(created["id"], self.vol_a_token).status_code, 200)

        before = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.vol_a_token)).json()
        self.assertEqual(before["contactPhone"], PHONE)
        self.assertEqual(before["lat"], KOCHI["lat"])
        self.assertEqual(before["profileSnapshot"]["bloodGroup"], "O+")

        revoked = self.client.post(
            f"/api/sos/{created['id']}/consent",
            headers=self._headers(self.user_a_token),
            json={"location": False, "contact": False, "medical": False},
        )
        self.assertEqual(revoked.status_code, 200, revoked.text)
        self.assertFalse(revoked.json()["consentLocation"])
        self.assertFalse(revoked.json()["consentContact"])
        self.assertFalse(revoked.json()["consentMedical"])

        after = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.vol_a_token)).json()
        self._assert_no_sensitive(after)
        self.assertTrue(after["approximate"])

        item = next(i for i in self._inbox(self.vol_a_token) if i["id"] == created["id"])
        self._assert_no_sensitive(item)

        # The mirrored assistance request must lose contact consent too.
        linked_id = f"req-sos-{created['id'][:8]}"
        linked = self.client.get(f"/api/requests/{linked_id}", headers=self._headers(self.vol_a_token))
        self.assertEqual(linked.status_code, 200, linked.text)
        self.assertNotIn("contactPhone", linked.json())
        self.assertNotIn("requesterEmail", linked.json())

    # -- TEST 10 -----------------------------------------------------------

    def test_10_owner_keeps_full_access(self):
        created = self._sos(
            "sec-owner-0010",
            location_consent=True,
            contact_consent=True,
            medical_consent=True,
            profile=PROFILE,
        )
        body = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.user_a_token)).json()
        self.assertEqual(body["contactPhone"], PHONE)
        self.assertEqual(body["location"]["lat"], KOCHI["lat"])
        self.assertEqual(body["profileSnapshot"]["allergies"], "Penicillin")

        listed = self.client.get("/api/sos", headers=self._headers(self.user_a_token)).json()["sos"]
        self.assertIn(created["id"], [row["id"] for row in listed])

        request = self._request()
        own = self.client.get(f"/api/requests/{request['id']}", headers=self._headers(self.user_a_token)).json()
        self.assertEqual(own["contactPhone"], PHONE)
        self.assertEqual(own["requesterEmail"], "demo.user@atlas.ai")

    # -- TEST 11 -----------------------------------------------------------

    def test_11_authorized_workflows_still_function(self):
        created = self._sos(
            "sec-flow-0011",
            location_consent=True,
            contact_consent=True,
            medical_consent=False,
        )
        self.assertEqual(self._accept(created["id"], self.vol_a_token).status_code, 200)
        ack = self.client.post(f"/api/sos/{created['id']}/acknowledge", headers=self._headers(self.vol_a_token))
        self.assertEqual(ack.status_code, 200, ack.text)
        self.assertEqual(ack.json()["status"], "acknowledged")
        done = self.client.post(
            f"/api/sos/{created['id']}/status",
            headers=self._headers(self.vol_a_token),
            json={"status": "completed", "note": "Assistance completed in the test."},
        )
        self.assertEqual(done.status_code, 200, done.text)
        self.assertEqual(done.json()["deliveryStage"], "COMPLETED")

        owner_view = self.client.get("/api/sos", headers=self._headers(self.user_a_token)).json()["sos"]
        self.assertEqual(next(r for r in owner_view if r["id"] == created["id"])["status"], "completed")

        request = self._request()
        accepted = self.client.patch(
            f"/api/requests/{request['id']}",
            headers=self._headers(self.vol_a_token),
            json={"status": "accepted", "assignedVolunteerId": "vol-priya"},
        )
        self.assertEqual(accepted.status_code, 200, accepted.text)
        updated = self.client.patch(
            f"/api/requests/{request['id']}",
            headers=self._headers(self.vol_a_token),
            json={"status": "completed"},
        )
        self.assertEqual(updated.status_code, 200, updated.text)
        self.assertEqual(updated.json()["status"], "completed")

    # -- TEST 12 -----------------------------------------------------------

    def test_12_offline_sync_is_still_idempotent(self):
        first = self._sos(
            "sec-offline-0012",
            location_consent=True,
            contact_consent=True,
            medical_consent=True,
            profile=PROFILE,
        )
        second = self._sos(
            "sec-offline-0012",
            location_consent=True,
            contact_consent=True,
            medical_consent=True,
            profile=PROFILE,
        )
        self.assertTrue(second["duplicate"])
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(second["consentContact"], True)
        self.assertEqual(second["profileSnapshot"]["bloodGroup"], "O+")

        linked_id = f"req-sos-{first['id'][:8]}"
        own = self.client.get(f"/api/requests/{linked_id}", headers=self._headers(self.user_a_token))
        self.assertEqual(own.status_code, 200, own.text)
        self.assertEqual(own.json()["status"], "open")

    # -- TEST 13 -----------------------------------------------------------

    def test_13_volunteer_list_never_exposes_profile_snapshot(self):
        created = self._sos(
            "sec-list-0013",
            location_consent=False,
            contact_consent=False,
            medical_consent=True,
            profile=PROFILE,
        )
        self.assertEqual(self._accept(created["id"], self.vol_a_token).status_code, 200)
        rows = self.client.get("/api/sos", headers=self._headers(self.vol_a_token)).json()["sos"]
        record = next(r for r in rows if r["id"] == created["id"])
        self.assertNotIn("profileSnapshot", record)
        self.assertNotIn("contactPhone", record)
        self.assertNotIn("lat", record)

        # The general assistance list is safe for every unassigned request too.
        listed = self.client.get("/api/requests", headers=self._headers(self.vol_a_token)).json()["requests"]
        for row in listed:
            if row.get("assignedVolunteerId") != "vol-priya":
                self._assert_no_sensitive(row, keys=("requesterEmail", "contactPhone", "lat", "lon"))

    # -- TEST 14 -----------------------------------------------------------

    def test_14_unauthorized_responses_contain_no_private_values(self):
        created = self._sos(
            "sec-leak-0014",
            location_consent=True,
            contact_consent=True,
            medical_consent=True,
            profile=PROFILE,
        )
        denied = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.user_b_token))
        self.assertEqual(denied.status_code, 403)
        text = denied.text
        self.assertNotIn(PHONE, text)
        self.assertNotIn("Penicillin", text)
        self.assertNotIn("demo.user@atlas.ai", text)
        self.assertEqual(set(denied.json().keys()), {"detail"})

        pending = self.client.post(
            f"/api/sos/{created['id']}/accept",
            headers=self._headers(self.pending_token),
        )
        self.assertEqual(pending.status_code, 403)
        self.assertNotIn(PHONE, pending.text)
        self.assertNotIn("Penicillin", pending.text)

    # -- audit -------------------------------------------------------------

    def test_15_audit_trail_is_written_without_sensitive_values(self):
        created = self._sos(
            "sec-audit-0015",
            location_consent=True,
            contact_consent=True,
            medical_consent=True,
            profile=PROFILE,
        )
        admin = self.client.get(f"/api/sos/{created['id']}", headers=self._headers(self.admin_token))
        self.assertEqual(admin.status_code, 200, admin.text)
        self.assertEqual(admin.json()["contactPhone"], PHONE)

        denied_attempt = self.client.post(
            f"/api/sos/{created['id']}/accept",
            headers=self._headers(self.pending_token),
        )
        self.assertEqual(denied_attempt.status_code, 403, denied_attempt.text)

        with db.db_session() as conn:
            rows = conn.execute(
                "SELECT actor_id, action, outcome, detail FROM security_audit ORDER BY created_at"
            ).fetchall()

        actions = {row["action"] for row in rows}
        self.assertIn("sos.view", actions)
        self.assertTrue(any(row["outcome"] == "denied" for row in rows))
        self.assertTrue(
            any(
                row["action"] in {"volunteer.verify", "volunteer.eligibility"} and row["outcome"] == "denied"
                for row in rows
            ),
            "unverified volunteer attempts must be audited",
        )
        for row in rows:
            self.assertNotIn(PHONE, row["detail"])
            self.assertNotIn("Penicillin", row["detail"])
            self.assertNotIn("9.97", row["detail"])
            # Detail only ever contains coarse categories.
            self.assertTrue(
                row["detail"] == "" or set(row["detail"].split(",")) <= {"profile", "medical", "contact", "location"}
            )

    # -- registration ------------------------------------------------------

    def test_16_self_registered_volunteer_is_pending(self):
        token, user = self._register("vol.selfserve@atlas.ai", "volunteer")
        self.assertEqual(user["volunteerVerification"], "pending")
        self.assertIsNotNone(user["volunteerId"])

        created = self._sos("sec-selfserve-0016")
        self.assertEqual(self._accept(created["id"], token).status_code, 403)

    # -- duplicate client id across accounts ------------------------------

    def test_17_client_id_cannot_be_replayed_by_another_account(self):
        created = self._sos("sec-replay-0017", token=self.user_a_token)
        replay = self.client.post(
            "/api/sos",
            headers=self._headers(self.user_b_token),
            json={
                "client_id": "sec-replay-0017",
                "hazard_type": "Flood",
                "severity": "high",
                "people": 1,
                "need": "Replay attempt.",
                "created_at_client": "2026-12-10T10:00:00.000Z",
            },
        )
        self.assertEqual(replay.status_code, 409, replay.text)
        self.assertNotIn(PHONE, replay.text)
        self.assertNotIn(created["id"], json.dumps(self.client.get("/api/sos", headers=self._headers(self.user_b_token)).json()))


if __name__ == "__main__":
    unittest.main()

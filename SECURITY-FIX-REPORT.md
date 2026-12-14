# ATLAS Security Fix Report

**Date:** 2026-12-12
**Scope:** SOS privacy, per-request consent, volunteer authorization, request IDOR, migration safety, audit logging, automated tests.
**Status:** Backend authorization and privacy fixes implemented and verified. 63 backend tests pass and the frontend production build succeeds. Live API checks confirm the reported leaks are closed for the tested paths. Remaining limitations are listed at the end.

---

## 1. Vulnerabilities found and fixed

| # | Vulnerability | Actual impact before the fix | Fix |
| --- | --- | --- | --- |
| 1 | `request_dict()` always returned `requesterEmail`, `contactPhone`, raw `lat/lon` and free-text `notes` | Any authenticated volunteer could read requester contact details, coordinates and notes via `GET /api/requests` or `GET /api/requests/{id}` | Viewer-aware `request_dict()` and `request_owner_response()` / `request_volunteer_response()`. Private keys are **omitted**, not blanked, unless the viewer is the owner, an admin, or the assigned volunteer with the relevant consent. |
| 2 | SOS list used one shape for every viewer | Assigned volunteers received contact name unconditionally, and phone/coordinates were gated by the wrong (location) flag; admin reads were not logged | Four serializers: owner, assigned responder, volunteer summary, admin. Contact, medical and location are gated independently. Admin access is audited. General volunteer lists never include `profileSnapshot`. |
| 3 | `PATCH /api/requests/{id}` trusted the client | **Any** account with `role=volunteer` — including self-registered, unverified accounts with no volunteer profile — could change any request status and supply `assignedVolunteerId` / `assignedVolunteerName`, enabling self-assignment and identity spoofing | Server-side relation checks; verified profile required; only an open, unassigned request can be accepted; a volunteer may only assign their own profile; display name is always read from the database; admins may assign a real verified profile. Unauthorized attempts return 403 and are audited. |
| 4 | `GET /api/requests/{id}` had no authorization | IDOR: any volunteer could read any request by guessing the id | `request_relation()` decides owner / admin / assigned / eligible-open / none. None gets 403. |
| 5 | Self-registration as `volunteer` created no volunteer record | Role alone was treated as operational; the account could accept SOS work | Registration now creates a `volunteers` row with `verification='pending'` and `availability='offline'`. Operational endpoints require a real verified profile. `public_user()` reports `volunteerVerification`. |
| 6 | Only one SOS consent flag | No contact consent, no medical consent, no timestamps, no revocation, no audit trail | Three independent consent flags with per-category timestamps, owner-only update endpoint, revocation enforced on every read, and a privacy-safe audit table. |
| 7 | Client-side identity fallback `'vol-priya'` in the frontend | UI could present actions for a volunteer identity the server never confirmed | Removed from `RequestsContext.jsx`, `Volunteers.jsx`; accept/decline/status require `user.volunteerId` and `volunteerVerification === 'verified'`. |
| 8 | No security audit trail | Sensitive admin/responder reads and denied attempts were invisible | `security_audit` table plus `services/audit.py`. Events store actor, action, resource, outcome and coarse category names only. Denials are committed before the 403 is raised. |

---

## 2. Permission rules now enforced

`services/access_control.py` resolves a **viewer relation** on every read and write.

| Viewer | SOS record | Sensitive fields |
| --- | --- | --- |
| Requester (owner) | Full record | Always sees their own contact, location and profile; consent flags show what is currently shared with responders |
| Administrator | Full record, audited | Sees the record for legitimate administration; audit row records only category names |
| Assigned verified volunteer | Minimum-necessary record | `contactName`/`contactPhone` only with **contact** consent; `lat`/`lon` only with **location** consent; `profileSnapshot` only with **medical** consent. Emergency-contact fields inside the profile additionally require contact consent |
| Unassigned verified volunteer | Inbox summary only | Approximate area, hazard, severity, people, need, match reason. No contact, coordinates, notes or profile |
| Pending / suspended / unlinked volunteer | None | 403 on inbox, accept, acknowledge, status and record reads |
| Any other authenticated user | None | 403 on SOS and request records that are not theirs |

Additional rules:

- `GET /api/sos` returns only records owned by, or assigned to, the caller (admins see all, audited).
- `GET /api/sos/{id}` returns 403 for anyone outside the owner/admin/assigned relation and audits the denial.
- Accept requires `verification='verified'` **and** `availability='available'`; an already-assigned request cannot be stolen.
- `PATCH /api/requests/{id}`: owners and admins may cancel; volunteers need a verified profile; accepting requires an open unassigned request; a volunteer can only assign their own profile; client-supplied display names are ignored.
- `GET /api/requests` is scoped: owners see their own, admins see all, volunteers see open requests plus their assignments; unassigned volunteer rows omit private keys.
- Duplicate `client_id` replay by a different account returns 409 and does not reveal the original record.

---

## 3. Consent model

Three independent categories on each SOS:

| Category | Backing column | Grants |
| --- | --- | --- |
| Location | `consent_location` + `consent_location_at` | Precise coordinates to the assigned responder |
| Contact | `consent_contact` + `consent_contact_at` | Contact name/phone and emergency-contact profile fields |
| Medical | `consent_medical` + `consent_medical_at` | Medical profile snapshot (blood group, allergies, conditions, medicines) |

- `POST /api/sos/{id}/consent` is **owner-only** and accepts any subset of `{location, contact, medical}`.
- Each change writes its own timestamp and updates `consent_updated_at`.
- Categories never imply one another. The medical profile can be shared without contact details; emergency-contact fields are stripped unless contact consent is also on.
- Revocation is enforced by re-reading the stored flags on **every** API call, so a previously assigned volunteer loses access immediately. Verified live: after revoking contact, the assigned volunteer's response no longer contained `contactPhone`, while medical consent remained independently active.
- New SOS records default all three consents to **false** unless the requester explicitly checked them. Legacy rows keep their old location flag and default contact/medical to **false**; no consent is granted retroactively.
- The linked assistance-request mirror receives `contact_consent` and `contact_consent_at`; revoking SOS contact consent propagates to that request.
- The frontend now exposes three explicit checkboxes on the SOS form, shows each category in the review step, and offers per-category share/withhold toggles on sent SOS records.

---

## 4. Migration

- Schema version: **2**, recorded in `schema_meta`.
- Additive only: `ALTER TABLE ... ADD COLUMN` for missing columns. No table, row or profile is deleted.
- New SOS columns: `consent_contact`, `consent_medical`, `consent_location_at`, `consent_contact_at`, `consent_medical_at`, `consent_updated_at`.
- New request column: `contact_consent_at`.
- New tables: `security_audit` (indexed by time and actor), `schema_meta`.
- Existing `sos.consent_location` values are preserved. New consent categories are not backfilled.
- `updated_at` is backfilled from `received_at` where missing.
- Verified on the real SQLite database before live testing: schema version 2, all pre-existing records still present.

---

## 5. Audit logging

`security_audit` records: id, actor id/role, action, resource type/id, outcome (`allowed` / `denied` / `granted` / `revoked`) and a sorted category list.

Events include:

- `sos.view`, `sos.list.admin`, `sos.list.assigned`, `sos.inbox.admin`
- `request.view.assigned`, `request.view.admin`, `request.assign`, `request.status`
- `consent.update` with outcome `granted` or `revoked`
- `sos.accept`, `sos.acknowledge`, `sos.status`, `sos.decline`, `sos.cancel`
- `volunteer.verify` / `volunteer.eligibility` denials
- `sos.create.duplicate_denied`

The audit writer accepts only the four category names (`profile`, `medical`, `contact`, `location`) and ignores anything else. It never receives field values. A live query for phone numbers, emails, `Penicillin` or coordinates inside `detail` returned **0 rows**.

---

## 6. Tests and verification (actual results)

### Automated backend tests

```
python -m unittest discover -s tests
Ran 63 tests in 5.698s
OK
```

This includes `backend/tests/test_security.py` (17 tests). The security suite uses a temporary SQLite database and fictional accounts (`demo.user@atlas.ai`, `demo.volunteer@atlas.ai`, `demo.admin@atlas.ai`, plus generated `user.b@`, `vol.b@`, `vol.pending@`, `vol.selfserve@` accounts). Negative tests assert that sensitive keys are absent from the **actual HTTP response body**, not merely hidden by React.

Coverage maps to the requested cases:

1. User A cannot read User B's SOS or profile.
2. Unassigned volunteer cannot read private SOS data; inbox summary is approximate.
3. Assigned volunteer needs medical consent for `profileSnapshot`.
4. Assigned volunteer needs contact consent for phone/name/emergency contact.
5. Assigned volunteer needs location consent for coordinates.
6. Volunteer cannot read or modify another volunteer's request; cannot steal assignment.
7. Pending/unverified volunteer cannot accept, open the inbox, or patch requests.
8. Changing the SOS id returns 403; unknown id returns 404.
9. Revoking consent immediately removes access, including on the mirrored request.
10. Owner keeps full access to their own SOS and request.
11. Authorized accept → acknowledge → completed workflow still works.
12. Offline duplicate sync remains idempotent and returns the same record.
13. General volunteer lists never expose `profileSnapshot` or private request keys.
14. 403 bodies contain only `{"detail": ...}` with no phone, allergy, email or coordinates.
15. Audit writes are privacy-safe and include denied unverified-volunteer attempts.
16. Self-registered volunteer is created `pending` and cannot act.
17. A `client_id` cannot be replayed by another account.

### Frontend production build

```
npm.cmd run build
✓ built in 12.19s
```

### Live API verification (real backend and real database)

A new fictional SOS was created with location consent on, contact and medical consent off:

```
inbox item:              approximate=True  hasPhone=False  hasProfile=False  hasLat=False
assigned before consent: hasPhone=False     hasProfile=False  lat=9.97  approximate=False
consent grant:           contact=True  medical=True  contactAt=2026-12-12T17:31:10.721Z
assigned after consent:  hasPhone=True      hasProfile=True   allergy=Penicillin
after contact revoke:    hasPhone=False     medical consent still active=True
admin read:              200
```

Live authorization checks with a freshly self-registered volunteer:

```
register pending:        verification=pending  volunteerId=vol-...
pending inbox:           403
pending PATCH request:   403
verified accept:         status=accepted  assignedName=Priya Nair  coords=True  contact=False
pending steal attempt:   403
```

Volunteer request list inspection: all unassigned rows omitted `requesterEmail`, `contactPhone` and `lat`. Rows that did include private fields were assigned to the calling volunteer and had explicit contact consent (or exact location precision).

Database before/after live checks (no deletions):

| Table | Before | After |
| --- | --- | --- |
| `sos` | 3 | 4 |
| `requests` | 5 | 7 |
| `users` | 3 | 4 |
| `volunteers` | 8 | 9 |
| `security_audit` | 0 | 26 |
| `schema_meta.version` | 2 | 2 |

The increases are the live verification records and their audit rows. Pre-existing records remain intact.

Final smoke pass after the last code change (same record, contact consent revoked, medical consent still on):

```
owner:    phone=True   profile=True   consentContact=False  consentMedical=True
assigned: phone=False  profile=True   lat=9.97             approximate=False
admin:    phone=True   adminAccess=True
health:   200
```

A final scan of every `security_audit.detail` value for test phone numbers, emails, `Penicillin` and coordinates returned **0 rows**.

---

## 7. Changed files

Backend:

- `backend/app/db.py` — schema v2, SOS/request columns, `security_audit`, `schema_meta`, generic additive migration.
- `backend/app/services/access_control.py` (new) — viewer relations, consent checks, filtered profile, verified/eligible volunteer guards, audit of denials.
- `backend/app/services/audit.py` (new) — privacy-safe audit writer and committed denial logging.
- `backend/app/serializers.py` — owner / assigned responder / volunteer summary / admin SOS serializers; viewer-aware request serializers; delivery labels.
- `backend/app/routers/sos.py` — scoped list, `GET /sos/{id}`, `POST /sos/{id}/consent`, audited reads and actions, consent-aware inbox, linked-request consent sync, strict accept/status checks.
- `backend/app/routers/requests.py` — scoped list/get, 403s, verified-profile gate, server-derived assignment, no trust in client volunteer ids/names.
- `backend/app/routers/auth.py` — volunteer self-registration creates a pending, offline profile.
- `backend/app/deps.py`, `backend/app/utils.py` — `volunteerVerification` in the public user.
- `backend/tests/test_sos.py` — updated consent semantics and assertion that revoked categories are omitted.
- `backend/tests/test_security.py` (new) — 17 security tests.

Frontend:

- `frontend/src/context/SosContext.jsx` — sends the three consent flags, maps server consent state, `updateConsent()`.
- `frontend/src/context/RequestsContext.jsx` — removed `'vol-priya'` fallbacks; verified-profile and real volunteer-id gates.
- `frontend/src/context/AuthContext.jsx` — local demo user carries volunteer verification.
- `frontend/src/lib/api.js` — `getSos`, `updateSosConsent`.
- `frontend/src/pages/Sos.jsx` — contact/medical consent checkboxes, review summary, per-category consent toggles.
- `frontend/src/pages/Volunteers.jsx` — removed volunteer-id fallback in assignment display.

Documentation:

- `README.md` — privacy, registration and API reference updates.
- `SECURITY-FIX-REPORT.md` (this file).

---

## 8. Remaining limitations

These are known gaps, not claims of full security coverage:

1. **Assistance requests have no separate location-consent column.** Raw coordinates on a request are visible to the assigned volunteer when the requester chose `locationPrecision='exact'`. That choice is an implicit location decision, not a revocable per-request consent like SOS. Legacy rows with exact precision remain visible. A follow-up migration should add `location_consent` / `location_consent_at` to `requests` and gate coordinates on it explicitly.
2. **No administrator UI/endpoint for approving self-registered volunteers.** Registration correctly creates a pending profile, but approval currently requires a database/admin operation. Until an approval workflow is added, self-registered volunteers stay pending.
3. **Audit tamper resistance.** `security_audit` is append-only by application convention; it is not cryptographically signed or protected against a local database owner editing it.
4. **No retention or erasure policy.** Records and audit rows are retained indefinitely in the local SQLite file.
5. **Rate limiting is only applied to AI endpoints.** Authentication and SOS/request writes have no dedicated throttling.
6. **Administrators see full records by design.** Access is audited, but separation-of-duties or break-glass approval is not implemented.
7. **JWT signing key length.** The test run warns that the configured HMAC key is 24 bytes, below the 32-byte recommendation for SHA-256. This is pre-existing and should be rotated to a longer secret for any non-demo deployment.
8. **The frontend still renders demo seed data in some volunteer-network views.** Operational accept/decline/status actions now require a real verified profile and are rejected by the backend otherwise, but the demo directory itself is not a live directory.

The reported vulnerabilities (cross-user SOS access, unassigned volunteer data exposure, missing per-category consent, request IDOR, unverified volunteer operations, client-controlled assignment) are covered by the passing automated tests and the live checks above.

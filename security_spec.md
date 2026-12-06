# Daymark Firestore Security Specification (Phase 0)

## 1. Data Invariants

1. **Strict Ownership Isolation**: Every document under `/users/{userId}`, `/users/{userId}/entries/{entryId}`, and `/users/{userId}/entries/{entryId}/photos/{photoId}` is readable and writable exclusively by the authenticated user whose `request.auth.uid == userId`.
2. **Verified Email Requirement**: All write operations (`create`, `update`, `delete`) strictly require `request.auth.token.email_verified == true`.
3. **Master Gate Relational Integrity**:
   - A `DiaryEntry` under `/users/{userId}/entries/{entryId}` cannot be created, updated, fetched, or deleted unless the parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
   - A `DiaryPhoto` under `/users/{userId}/entries/{entryId}/photos/{photoId}` cannot be created, updated, fetched, or deleted unless the parent `/users/{userId}/entries/{entryId}` document exists and belongs to `request.auth.uid`.
4. **Path Variable & Date Key Hardening**:
   - `userId` and `photoId` must match `^[a-zA-Z0-9_\-]+$` (1–128 chars).
   - `entryId` must strictly match ISO date format `^[0-9]{4}-[0-9]{2}-[0-9]{2}$` and equal `incoming().date` (or `incoming().entryId` on photos).
5. **Immutable Audit & Identity Fields**: `uid`, `userId`, `date`, `entryId`, and `createdAt` can never be mutated after creation.
6. **Temporal Integrity**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
7. **Volumetric & Array Boundaries**: All strings enforce exact `.size()` bounds synchronized with `firebase-blueprint.json`; all arrays enforce strict `.size() <= MAX` and first-element type validation.
8. **Secure List Queries**: No blanket reads; `/users` has no `allow list`; subcollection `allow list` rules explicitly validate `userId == request.auth.uid && resource.data.userId == request.auth.uid` without `get()`/`exists()` calls.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Adversarial Payload / Condition | Expected Result |
|---|---|---|---|---|
| 1 | **Cross-Tenant Profile Read** | `/users/victimUid` | `get` as `attackerUid` | `PERMISSION_DENIED` |
| 2 | **Unverified Email Write** | `/users/attackerUid` | `create` with `email_verified: false` | `PERMISSION_DENIED` |
| 3 | **Shadow Field Injection (Ghost Key)** | `/users/u1` | `create` including extra `"isAdmin": true` | `PERMISSION_DENIED` |
| 4 | **Identity Spoofing on Entry** | `/users/u1/entries/2026-12-03` | `create` with `userId: "victimUid"` | `PERMISSION_DENIED` |
| 5 | **Orphaned Entry Without Parent Profile** | `/users/u1/entries/2026-12-03` | `create` when `/users/u1` does not exist | `PERMISSION_DENIED` |
| 6 | **ID Poisoning (Malformed Entry ID)** | `/users/u1/entries/../../../etc` | `create` with non-ISO date document ID | `PERMISSION_DENIED` |
| 7 | **Client-Forged Timestamp** | `/users/u1/entries/2026-12-03` | `create` with `createdAt: Timestamp(2020-01-01)` instead of `request.time` | `PERMISSION_DENIED` |
| 8 | **Immutable Field Tampering** | `/users/u1/entries/2026-12-03` | `update` attempting to change `date` or `createdAt` | `PERMISSION_DENIED` |
| 9 | **Denial-of-Wallet String Overflow** | `/users/u1/entries/2026-12-03` | `update` with `notes` string exceeding 10,000 chars | `PERMISSION_DENIED` |
| 10 | **Unbounded Array / Wrong Type Injection** | `/users/u1/entries/2026-12-03` | `update` with `meals: ["not-a-map"]` or 25 meals (> 20 limit) | `PERMISSION_DENIED` |
| 11 | **Orphaned Photo Attachment** | `/users/u1/entries/2026-12-03/photos/p1` | `create` when parent entry `2026-12-03` does not exist | `PERMISSION_DENIED` |
| 12 | **Cross-User Subcollection List Scraping** | `/users/victimUid/entries` | `list` query executed by `attackerUid` | `PERMISSION_DENIED` |

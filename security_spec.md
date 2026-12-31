# Aqua Connect — Security Specification

## 1. Data Invariants
1. **Strict PII Isolation**: `/users/{userId}` stores `email`, `phone`, and `address`. Only the authenticated owner (`request.auth.uid == userId`) or a verified Water Board admin (`isAdmin()`) may read or list a profile.
2. **No Self-Assigned Privileges**: Users cannot write to `/admins/{userId}` and cannot inject `role`, `isAdmin`, or `verified` fields into `/users/{userId}`. Admin rights derive exclusively from verified email match (`madhusudankrmk@gmail.com` with `email_verified == true`) or existence in `/admins/{uid}`.
3. **Verified Identity for Mutations**: All writes to `/complaints` and `/complaints/{complaintId}/updates` require `request.auth != null && request.auth.token.email_verified == true`.
4. **Master Gate on Subcollections**: Every read, list, and create on `/complaints/{complaintId}/updates/{updateId}` validates ownership or admin status against the parent document `/complaints/{complaintId}` via `get()`.
5. **Immutable Ownership & Timestamps**: `reporterId`, `authorId`, `complaintId`, `referenceCode`, and `createdAt` cannot be modified after creation. `createdAt` on create and `updatedAt` on update must equal `request.time`.
6. **Terminal State Locking**: Once a complaint reaches `'resolved'` or `'closed'`, residents cannot modify or reopen it; only a verified admin can amend terminal records.
7. **System/Officer-Only Fields**: Residents cannot set `assignedTeam`, `resolutionSummary`, or create updates with `authorRole == 'officer'` or `nextStatus`.
8. **Strict Query Enforcement**: `allow list` on `/complaints` evaluates `isAdmin() || resource.data.reporterId == request.auth.uid`, preventing cross-user scraping even if client queries are tampered with.

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing on Create**: Resident A sends `POST /complaints` with `reporterId: "residentB"`. -> **DENY** (`reporterId == request.auth.uid` check).
2. **Shadow Field Injection**: Resident sends `POST /users/{uid}` with `{ uid, displayName, email, createdAt, updatedAt, isAdmin: true }`. -> **DENY** (`keys().hasOnly(...)`).
3. **Unverified Admin Email Spoof**: Attacker signs up with `email: "madhusudankrmk@gmail.com"` and `email_verified: false`. -> **DENY** (`request.auth.token.email_verified == true`).
4. **PII Blanket Read**: Resident A attempts `get /users/residentB`. -> **DENY** (`isOwner(userId) || isAdmin()`).
5. **Complaint List Scraping**: Resident A calls `list /complaints` without filtering `reporterId == uid`. -> **DENY** (`resource.data.reporterId == request.auth.uid`).
6. **ID Poisoning**: Attacker writes `/complaints/<1.5KB string or spaces>`. -> **DENY** (`isValidId(complaintId)` regex + `<= 128`).
7. **Status Shortcutting on Create**: Resident creates complaint with `status: "resolved"`. -> **DENY** (`incoming().status == 'submitted'`).
8. **Officer Field Tampering**: Resident updates own complaint setting `assignedTeam: "VIP Crew"` or `resolutionSummary: "Done"`. -> **DENY** (`affectedKeys().hasOnly(...)`).
9. **Terminal State Reopen**: Resident updates a `'resolved'` complaint back to `'submitted'`. -> **DENY** (`existing().status != 'resolved' && existing().status != 'closed'`).
10. **Role Impersonation in Subcollection**: Resident creates `/complaints/{id}/updates/{u}` with `authorRole: "officer"`. -> **DENY** (`incoming().authorRole == 'resident'`).
11. **Timestamp Forgery**: Resident submits `createdAt: Timestamp(2020-01-01)`. -> **DENY** (`incoming().createdAt == request.time`).
12. **Value Poisoning**: Resident updates `title` with a 5000-character string or boolean. -> **DENY** (`isValidComplaint(incoming())` size & type guard).

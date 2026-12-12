# TubePilot Studio — Firestore Security Specification

## 1. Data Invariants
1. **Default Deny:** Any path outside `/users/{userId}`, `/admins/{adminId}`, `/settings/platform`, and `/invites/{inviteId}` is denied for both read and write.
2. **Verified Identity Required:** All reads and writes require an authenticated Firebase user with `request.auth.token.email_verified == true`.
3. **PII Isolation:** `/users/{userId}` and `/invites/{inviteId}` contain customer emails and admin notes. Only the owning user (matching `uid` or verified lowercase `email`) or an admin (`isAdmin()`) may read them. No blanket `isSignedIn()` reads or list queries exist.
4. **No Self-Privilege Escalation:** Regular users can NEVER assign `role: "admin"`, modify `role`, `status`, `plan`, `channelLimit`, `expiresAt`, or `notes` on their own `/users/{uid}` document, nor write to `/admins/{adminId}` or `/settings/{settingId}`.
5. **Atomic Invite Claiming:** Claiming a pre-approved `/invites/{inviteId}` during first sign-in requires the invite to exist in `pending` state, match the user's verified email, match the exact incoming `plan`, `channelLimit`, and `expiresAt`, and atomically transition the invite to terminal `claimed` state in the same batch (`getAfter`).
6. **Temporal & Immutable Integrity:** `createdAt`, `uid`, `email` (for non-admins), `createdBy`, `grantedBy`, and `inviteId` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.

## 2. "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Promote to Admin on Create:** Regular user creates `/users/{myUid}` with `{ role: "admin", status: "active", plan: "agency", channelLimit: -1 }`.
2. **Unverified Admin Email Spoof:** User with `email: "impressionschoolsindia@gmail.com"` and `email_verified: false` reads `/users`.
3. **Self-Upgrade Plan on Update:** Regular user updates `/users/{myUid}` changing `plan: "agency"` and `channelLimit: -1`.
4. **Self-Unban / Self-Approve on Update:** Pending or suspended user updates `/users/{myUid}` changing `status: "active"`.
5. **Shadow Ghost Field Injection:** Regular user updates `/users/{myUid}` adding `{ isVerifiedPro: true }`.
6. **Cross-User PII Read:** Regular user A calls `get('/users/' + userBUid)` or `list('/users')` without filter.
7. **ID Poisoning (Oversized Path ID):** Attacker creates `/users/` with a 200-char or special-character document ID.
8. **Forge Client Timestamp:** Regular user creates `/users/{myUid}` with backdated `createdAt` (`!= request.time`).
9. **Unauthorized Admin Grant Creation:** Regular user creates `/admins/{myUid}` to grant themselves admin role.
10. **Settings Tampering:** Regular user updates `/settings/platform` setting `requireApproval: false`.
11. **Steal Another User's Invite:** User A claims `/invites/{inviteForUserB}` whose `email` belongs to User B.
12. **Replay Claimed Invite / Plan Tamper:** User A creates `/users/{myUid}` referencing an invite with `plan: "solo"` while setting incoming `plan: "agency"`, or updates a `claimed` invite back to `pending`.

## 3. Relationship Mapping
- **Master Admin Authority:** Super Admin (`impressionschoolsindia@gmail.com` with `email_verified == true`) + `/admins/{uid}` trusted documents.
- **User Accounts:** `/users/{userId}` owned by `userId == request.auth.uid`, administered by `isAdmin()`.
- **Pre-Approval Invites:** `/invites/{inviteId}` authored by `isAdmin()`, claimable once atomically by the verified matching email during `/users/{userId}` creation.
- **Platform Settings:** `/settings/platform` authored by `isAdmin()`, readable (`get` only) by verified signed-in users for onboarding status evaluation.

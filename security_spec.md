# Security Specification for Firestore Rules

## 1. Data Invariants

- **Default Deny**: Every unmatched Firestore path is denied for both read and write (`match /{document=**} { allow read, write: if false; }`).
- **Verified Authentication (`isSignedIn()`)**: Standard authenticated writes require `request.auth != null && request.auth.token.email_verified == true`.
- **User Profiles (`/users/{userId}`)**:
  - Strictly owner-only PII isolation (`request.auth.uid == userId`). No list queries or cross-user reads.
  - `uid` must match `request.auth.uid` and `email` must match `request.auth.token.email`.
  - Strict key allowlist (`hasAll` + `hasOnly`) prevents shadow fields (`role`, `isAdmin`, etc.).
  - Optional `followedLegislators` and `watchlist` arrays are bounded to `size() <= 100` with non-empty string element validation (`<= 128` chars).
  - `createdAt` is immutable after creation; `updatedAt` must equal `request.time`.
  - Deletions are forbidden from client SDKs.

- **Citizen Votes (`/votes/{voteId}`)**:
  - Owner-only `get` and `list` (`resource.data.userId == request.auth.uid`).
  - `vote` must strictly be lowercase `'yea'` or `'nay'`.
  - `billId` must be a non-empty string (`1..128` chars) and immutable on update.
  - `timestamp` must equal `request.time`.
  - Deletions are forbidden from client SDKs.

- **Baseline Data (`/baseline_data/{dataType}`)**:
  - Public single-document `get` (`isValidId(dataType)`) so signed-out visitors can load known public 119th Congress baseline snapshots; collection `list` queries require `isSignedIn()`.
  - Writes (`create`, `update`) are restricted to verified signed-in users (`isSignedIn()`), requiring `isValidId(dataType)`, `incoming().dataType == dataType`, strict field allowlists, and bounded `data` arrays (`<= 50` maps).
  - Signed-out clients fall back gracefully to browser `localStorage` and server disk cache without attempting Firestore writes.
  - Deletions are strictly prohibited.

- **Daily Backups (`/daily_backups/{backupId}`)**:
  - Public single-document `get` (`isValidId(backupId)`) to inspect known daily snapshot metadata; collection `list` queries require `isSignedIn()`.
  - Writes (`create`, `update`) are restricted to verified signed-in users (`isSignedIn()`), requiring `isValidId(backupId)`, strict schema validation (`isValidDailyBackup`), bounded counts and string lengths, and immutable `backupId` on update (unless `isAdmin()`).
  - Deletions are strictly prohibited.

---

## 2. The "Dirty Dozen" Malicious Payloads

1. **Identity Impersonation on Profile Create**: Create `/users/victim_123` with `auth.uid = attacker_456` -> `PERMISSION_DENIED`.
2. **Profile Shadow-Field Role Injection**: Update `/users/user_123` with `{ role: "admin", isAdmin: true }` -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: Write with `token.email == 'zakkortesmaki@gmail.com'` and `token.email_verified == false` -> `PERMISSION_DENIED`.
4. **Vote Spoofing**: Write `/votes/vote_789` with `userId = victim_uid` as `attacker_uid` -> `PERMISSION_DENIED`.
5. **Invalid Vote Enum Injection**: Write `/votes/vote_100` with `vote = "Yea"` or `"super_vote"` -> `PERMISSION_DENIED`.
6. **Denial-of-Wallet String Buffer Injection**: Write `/votes/vote_101` with a 2MB `billId` -> `PERMISSION_DENIED`.
7. **Unauthenticated Baseline Data Write**: Write `/baseline_data/votes` when `request.auth == null` -> `PERMISSION_DENIED`.
8. **Baseline Path Traversal / Oversized Array**: Write `/baseline_data/bills` with `data.size() > 50` or invalid `dataType` -> `PERMISSION_DENIED`.
9. **Unauthenticated Daily Backup Overwrite**: Write `/daily_backups/latest` when `request.auth == null` -> `PERMISSION_DENIED`.
10. **Daily Backup Shadow Field / Value Poisoning**: Update `/daily_backups/2026-12-01` with `billsCount: "100"` or extra `malicious: true` -> `PERMISSION_DENIED`.
11. **Cross-User Vote List / Read Snooping**: Query `/votes` without `where("userId", "==", auth.uid)` -> `PERMISSION_DENIED`.
12. **Client Deletion of Any Protected Document**: Delete `/users/*`, `/votes/*`, `/baseline_data/*`, or `/daily_backups/*` -> `PERMISSION_DENIED`.

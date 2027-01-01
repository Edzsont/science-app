# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity Isolation**: `users/{uid}` is readable and writable strictly by `request.auth.uid == uid` with verified Google authentication (`email_verified == true` and `providerId == 'google.com'`). No email or real Google display name is ever stored in either collection.
2. **Atomic Username Uniqueness**: Every `users/{uid}` document must point to an existing `usernames/{reservationId}` owned by the same `uid` with matching `username` and `usernameKey` (enforced via `getAfter()` on create, rename, variant edit, and release). Orphaned reservations are impossible.
3. **Username Format & Equivalence**: `username` must be 5–24 chars, start and end with a Unicode letter or digit, contain only Unicode letters, ASCII digits, `.`, `_`, `-`, and single spaces, have no consecutive separators, and have at least 5 letters/digits.
4. **Cooldown Integrity**: On initial signup `usernameChangeCount == 0` and `lastUsernameChangedAt == request.time`. First change increments `0 -> 1` without waiting. Subsequent changes require `request.time >= existing().lastUsernameChangedAt + duration.value(182, 'd')`.
5. **No Collection Scraping**: `allow list: if false;` on both `users` and `usernames`. Availability checks use single-document `get` on `usernames/{reservationId}`.
6. **Bounded Avatar Storage**: `avatarType` is restricted to `['initials', 'google', 'builtin', 'custom']`, `avatarColor` must be `#RRGGBB`, and `avatarValue` is validated by type and size (`<= 45000` chars for `128x128` base64 data URLs; `^/assets/avatars/[A-Za-z0-9._-]+$` for built-ins; `^https://` for Google photos; `""` for initials).
7. **Temporal Integrity & Strict Keys**: `createdAt`, `updatedAt`, and `lastUsernameChangedAt` must equal `request.time` on write. All creates enforce `hasAll` + `hasOnly`; all updates use action-based `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Malicious Payloads
1. **Cross-User Profile Read**: User B executes `get /users/userA` -> `PERMISSION_DENIED`.
2. **Impersonated Profile Create**: User B creates `/users/userB` with `{ uid: "userA", ... }` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection**: User creates `/users/userA` with extra `{ isAdmin: true }` -> `PERMISSION_DENIED`.
4. **Unverified Token Write**: Verified claim `email_verified: false` attempts write -> `PERMISSION_DENIED`.
5. **Non-Google Provider Spoof**: Create with `{ providerId: "password" }` -> `PERMISSION_DENIED`.
6. **Short / Separator-Only Username**: `{ username: "a._-1" }` (only 2 letters/digits) -> `PERMISSION_DENIED`.
7. **Orphaned Username Reservation**: Create `/usernames/abc` without atomically creating matching `/users/uid` -> `PERMISSION_DENIED`.
8. **Hijack Existing Reservation**: User B attempts `delete` or `update` on `/usernames/john_doe_id` owned by User A -> `PERMISSION_DENIED`.
9. **Cooldown Bypass**: User with `usernameChangeCount: 1` and recent `lastUsernameChangedAt` attempts to change username or reset `usernameChangeCount: 0` -> `PERMISSION_DENIED`.
10. **Oversized Custom Avatar**: Update with `avatarType: "custom"` and 500 KB base64 payload or `javascript:` URL -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Create with backdated `createdAt` or `lastUsernameChangedAt` not equal to `request.time` -> `PERMISSION_DENIED`.
12. **Directory Scraping**: Signed-in user runs `list /users` or `list /usernames` -> `PERMISSION_DENIED`.

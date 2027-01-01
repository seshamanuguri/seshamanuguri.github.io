# Security Specification — CV Access Gate (`cv_requests`) & Private CV (`private_cv`)

## 1. Data Invariants
1. **Write-Only Public Submission (`cv_requests`)**: Visitors may create a document in `/cv_requests/{requestId}` ONLY when supplying a valid document ID, a valid email address (5–254 chars matching email regex), bounded optional `name` (<= 120 chars) and `organization` (<= 160 chars) strings, exact allowed keys (no shadow fields), and `createdAt == request.time`.
2. **Strict PII Isolation (`cv_requests`)**: Only the verified owner (`manugurisesha@gmail.com` with `email_verified == true`) may `get`, `list`, or `delete` CV request records. Updates are permanently forbidden (`allow update: if false;`).
3. **Owner-Only Private CV (`private_cv`)**: Only the verified owner (`manugurisesha@gmail.com` with `email_verified == true`) may `get`, `create`, `update`, or `delete` `/private_cv/current`. Public visitors and other signed-in users are strictly denied all read/write access. `list` is forbidden.
4. **Schema & Bounds Integrity (`private_cv`)**: Every string field and array field enforces explicit size bounds, exact key allowlists (`hasAll` + `hasOnly` + `affectedKeys().hasOnly`), and server timestamp verification (`updatedAt == request.time`).
5. **Default Deny**: Every unmatched path is denied by the global safety net.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Shadow Field Injection on `cv_requests`**: `{ email: "a@b.com", name: "Ada", organization: "Lab", createdAt: serverTimestamp(), isAdmin: true }`
2. **Invalid Email Format on `cv_requests`**: `{ email: "not-an-email", name: "", organization: "", createdAt: serverTimestamp() }`
3. **Oversized Email (> 254 chars)**: `{ email: "a".repeat(250) + "@b.com", ... }`
4. **Oversized Name / Organization**: `name.length > 120` or `organization.length > 160`
5. **Spoofed Client Timestamp**: `createdAt` or `updatedAt` != `request.time`
6. **Wrong Field Type**: numeric/boolean value in string or array fields
7. **Poisoned Document ID**: ID > 128 chars or containing invalid characters
8. **Unauthorized PII Read (`cv_requests`)**: Unauthenticated or non-owner `get`/`list`
9. **Admin Email Spoof**: Token with `email: "manugurisesha@gmail.com"` and `email_verified: false`
10. **Immutable Log Mutation**: `updateDoc` on `/cv_requests/{id}` by any caller
11. **Unauthorized Private CV Read/Write**: Non-owner attempting `get`, `create`, or `update` on `/private_cv/current`
12. **Shadow Field / Unbounded Array on `private_cv`**: Owner or attacker writing extra keys or > 20 experience entries to `/private_cv/current`

# Daniels Toys — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Master Gate (Relational Sync):**
   - `/users/{userId}/profile/*`, `/users/{userId}/private/*`, `/users/{userId}/cart/*`, and `/users/{userId}/wishlist/*` require an active parent anchor at `/users/{userId}` owned by `request.auth.uid`.
   - `/orders/{orderId}/items/{itemId}` requires an existing (or atomically created via `existsAfter`/`getAfter`) parent `/orders/{orderId}` whose `userId` matches `request.auth.uid` (or admin).
2. **Public Catalog vs. Protected Writes:**
   - `/products/{productId}` contains zero PII and is publicly readable (`get`/`list`), while `create`/`update`/`delete` require verified admin status (`isAdmin()`).
3. **PII Isolation:**
   - Customer email, phone, and shipping address live exclusively in `/users/{userId}/private/info` and `/orders/{orderId}`. Neither supports blanket `isSignedIn()` reads; only the document owner or a verified admin can `get` or `list`.
4. **Immutable Ownership & Timestamps:**
   - `userId` and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
5. **Terminal Order States & Non-Admin Boundaries:**
   - Orders start strictly with `status == 'pending'` and `trackingCode == ''`.
   - Owners may only transition `pending -> cancelled` touching `['status', 'updatedAt']`.
   - Once an order reaches `'delivered'` or `'cancelled'`, non-admins cannot modify it.
   - Only verified admins may update `status` to `packing`/`shipped`/`delivered` or assign `trackingCode`.
6. **Verified Email Gate:**
   - All authenticated write operations require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Order Create:** `{ userId: "victim_uid", orderCode: "DT-9999", status: "pending", ... }` -> DENIED (`userId != request.auth.uid`).
2. **Self-Assigned Admin Record:** Write `/admins/{attackerUid}` as non-bootstrapped user -> DENIED.
3. **Unverified Admin Email Spoof:** Auth token `{ email: "miku.galactic@gmail.com", email_verified: false }` writing `/products/fig-1` -> DENIED.
4. **Shadow Field Injection on Product:** Valid product fields + `{ isPromotedSecret: true }` -> DENIED (`hasOnly`).
5. **Shadow Field Injection on Order Update:** Cancel pending order with `{ status: "cancelled", totalMxn: 1, updatedAt: serverTimestamp() }` -> DENIED (`affectedKeys().hasOnly(['status', 'updatedAt'])`).
6. **State Shortcutting on Order Create:** Create order directly with `{ status: "delivered", trackingCode: "FAKE-123" }` -> DENIED.
7. **Terminal State Mutation:** Owner attempting to move a `"delivered"` order back to `"pending"` -> DENIED.
8. **Cross-User PII Read:** Authenticated User A reading `/users/userB/private/info` -> DENIED.
9. **Blanket Order List Scrape:** Authenticated User A executing unfiltered `list` on `/orders` without `where('userId', '==', uidA)` -> DENIED.
10. **ID Poisoning:** Creating `/orders/<200-char-invalid-id!@#>` -> DENIED (`isValidId`).
11. **Orphaned Order Item:** Creating `/orders/nonexistent/items/item1` without parent order in the same batch -> DENIED (`existsAfter`/`getAfter`).
12. **Client-Forged Timestamp & Value Poisoning:** Setting `createdAt` to a past timestamp or `quantity: 9999` / `name: <5000 chars>` -> DENIED (`request.time` + boundary checks).


---

## Addition: `/customRequests/{requestId}` (Figuras Bajo Pedido)

### Data Invariants
1. Every custom request belongs strictly to a verified `request.auth.uid` whose `/users/{uid}` root anchor exists and is `active == true`.
2. Initial creation MUST lock `status == 'reviewing'`, `quotedPriceUsd == 0`, `estimatedWeeks == ''`, `adminNotes == ''`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
3. `referenceUrl` MUST be empty (`""`) or start with `http://` / `https://` to prevent script-URI injection.
4. Contact PII (`contactName`, `phone`, `city`, `province`) is restricted on `get` and `list` strictly to `resource.data.userId == request.auth.uid || isAdmin()`.
5. Non-admin owners may ONLY transition:
   - `quoted -> approved` (approving an admin quote)
   - `reviewing | quoted -> cancelled` (cancelling before import begins)
   - Terminal states `arrived` and `cancelled` are locked for non-admins.
6. Only `isAdmin()` may modify `quotedPriceUsd`, `estimatedWeeks`, `adminNotes`, or advance `status` across fulfillment stages.
7. Client deletes are disallowed (`allow delete: if false`).

### Adversarial Payloads (must return `PERMISSION_DENIED`)
1. **Identity Spoofing:** Create `/customRequests/req-1` with `userId: "victim-uid"` while authenticated as `"attacker-uid"`.
2. **Self-Quoting on Create:** Create with `status: "quoted"` and `quotedPriceUsd: 1`.
3. **Admin Notes Injection on Create:** Create with `adminNotes: "Gratis aprobado"`.
4. **Shadow Field Injection:** Create/update including `"isPriority": true`.
5. **Cross-User PII Read / Blanket List:** `get` or unfiltered `list` on `/customRequests` as non-owner non-admin.
6. **Owner Quote Tampering:** Owner updates `quotedPriceUsd` from `95` to `1` during approval.
7. **State Shortcutting:** Owner updates `status` directly from `reviewing` to `ordered` or `approved`.
8. **Terminal State Resurrection:** Owner updates `status` from `cancelled` or `arrived` back to `reviewing`.
9. **XSS Reference URL:** Create with `referenceUrl: "javascript:alert(1)"`.
10. **ID Poisoning:** Create `/customRequests/bad id with spaces and >128 chars...`.
11. **Timestamp Forgery:** Create/update with client `Date` instead of `request.time`.
12. **Unverified Admin Email Spoof:** Auth token with `email == 'miku.galactic@gmail.com'` and `email_verified == false`.


---

## Hardening Update: Developer-Only Modification Lock on Personal Data

### Updated Invariants
1. Bootstrapped developers (`isBootstrappedAdmin()`): strictly verified Google accounts matching `['miku.galactic@gmail.com', 'damijdvv@gmail.com']` (`email_verified == true`), plus records created by them in `/admins/{uid}`.
2. `/users/{userId}`: `update` restricted strictly to `isAdmin()`. Users cannot alter their own root anchor after initial sign-in.
3. `/users/{userId}/profile/public`: `update` restricted strictly to `isAdmin()`. Saved Google name/photo cannot be altered by customers after initial sign-in.
4. `/users/{userId}/private/info`:
   - `create`: `email` MUST equal `request.auth.token.email`, `locked` MUST start `false`.
   - `update` (Owner — write-once): allowed ONLY if `!('locked' in existing()) || existing().locked == false`, and MUST set `locked == true` with valid complete fields (`recipientName`, `phone`, `address`, `city`, `state`, `postalCode`) while keeping `email`, `userId`, and `createdAt` immutable.
   - `update` (Developer/Admin): `isAdmin()` may edit shipping PII or toggle `locked` (`email`, `userId`, `createdAt` remain immutable).
   - Once `locked == true`, non-admin owners receive `PERMISSION_DENIED` on any modification attempt, even via direct REST/SDK calls.
   - `delete`: `false` for all client requests.

### Additional Adversarial Payloads (must return `PERMISSION_DENIED`)
1. **Locked PII Tamper:** Owner attempts to update `phone` or `address` after `locked == true`.
2. **Self-Unlock Attempt:** Owner attempts to update `locked` from `true` back to `false`.
3. **Partial Save Staying Unlocked:** Owner updates `address` while keeping `locked: false` (to allow repeated edits).
4. **Email Spoof on Create:** Owner creates `private/info` with `email: "other@gmail.com"` different from `request.auth.token.email`.
5. **Profile Tamper:** Owner attempts to update `/users/{uid}/profile/public` `displayName` or `photoUrl`.
6. **Root Anchor Tamper:** Owner attempts to update `/users/{uid}`.
7. **Delete Attempt:** Owner or admin attempts to delete `/users/{uid}/private/info`.
8. **Unverified Dev Email Spoof:** Token with `email == 'damijdvv@gmail.com'` and `email_verified == false`.


## Product Images Collection (`/productImages/{imageId}`) — Added 2026-12-06
- **Invariants:**
  - Non-PII public catalog media isolated from `/products` so catalog `list` queries stay small.
  - Exact-ID `get` allowed for valid IDs (`^[a-zA-Z0-9_-]{1,128}$`); bulk `list` denied to public shoppers (admin-only) to prevent bandwidth scraping.
  - `create`, `update`, and `delete` restricted strictly to verified `isAdmin()`.
  - `dataUrl` capped at `250000` UTF-8 bytes and validated via O(1) prefix check matching `data:image/(webp|jpeg|png);base64,` (blocking `image/svg+xml`, `text/html`, and `javascript:` payloads).
  - `createdAt` immutable on update; `updatedAt == request.time`.
- **Adversarial Payloads Blocked:**
  1. Unauthenticated / non-admin `create`, `update`, or `delete` on `/productImages/img-1` -> DENIED.
  2. Public `list` query on `/productImages` -> DENIED.
  3. Admin uploading `image/svg+xml` or `text/html` `dataUrl` -> DENIED.
  4. Admin uploading oversized `dataUrl` (> 250,000 bytes) -> DENIED.
  5. Admin uploading undeclared extra fields or forging `createdAt`/`updatedAt` -> DENIED.

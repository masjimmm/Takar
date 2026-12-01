# Takar Firestore Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants
1. **Default Deny**: Every unmatched path (including `/test/connection` or unknown subcollections) is denied by a catch-all `match /{document=**}`.
2. **Verified Identity**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **RBAC Isolation**: Regular users can ONLY read/write their own `users/{uid}`, `meal_logs`, `weight_logs`, and `hydration_logs`. Users CANNOT self-assign `role: "admin"` on create or mutate `role` on update.
4. **Bootstrapped Admin**: Only `jimmyjuan0305@gmail.com` with `email_verified == true` (and records in `/admins/{uid}` for single-doc ops) has Admin visibility across all users and unified meal entries.
5. **Global Consistency (No Orphans)**: Creating a `meal_logs`, `weight_logs`, or `hydration_logs` document requires `exists(/databases/$(database)/documents/users/$(request.auth.uid))`.
6. **Temporal Integrity & Immutability**: `createdAt == request.time` on create and immutable on update; `updatedAt == request.time` on create and update; `uid`/`userId`/`email`/`userEmail`/`foodId`/`dateKey` are immutable on update.
7. **Volumetric & Type Safety**: Every document ID passes `isValidId()` (`^[a-zA-Z0-9_-]+$`, <= 128 chars), every string enforces explicit `.size()` bounds and regex patterns synchronized with `firebase-blueprint.json`, and every write enforces exact `keys().hasAll(...)` / `keys().hasOnly(...)` or `affectedKeys().hasOnly(...)`.
8. **Secure List Queries**: `allow list` never uses `get()`/`exists()` and explicitly requires `existing().userId == request.auth.uid || isBootstrappedAdmin()` (or `existing().uid == request.auth.uid || isBootstrappedAdmin()` on `/users`).

## 2. The "Dirty Dozen" Adversarial Payloads
Every payload below MUST return `PERMISSION_DENIED`:

1. **Self-Admin Escalation on Create (`/users/{uid}`)**:
   `{ "uid": "userA", "displayName": "Hacker", "email": "hacker@example.com", "role": "admin", "targetCalories": 2000, "mealReminderEnabled": false, "createdAt": "<SERVER_TIME>", "updatedAt": "<SERVER_TIME>" }`
2. **Shadow Ghost Field Injection on Create (`/meal_logs/{logId}`)**:
   Valid `MealLog` payload plus `"isVerified": true` (must fail `hasOnly`).
3. **Role Mutation via Update (`/users/{uid}`)**:
   Updating `users/userA` with `{ "role": "admin", "updatedAt": "<SERVER_TIME>" }` (must fail `affectedKeys().hasOnly` & immutability).
4. **Identity Spoofing on Meal Create (`/meal_logs/{logId}`)**:
   Signed in as `userA`, creating a `meal_logs` doc with `"userId": "userB"`.
5. **Email Spoofing Attack (Unverified Admin Email)**:
   Auth token with `email: "jimmyjuan0305@gmail.com"` and `email_verified: false` attempting `list` on `/meal_logs` or `/users`.
6. **PII Blanket Read (`/users/userB`)**:
   Signed in as verified `userA`, issuing `get` on `/users/userB`.
7. **Unscoped List Query Scraping (`/meal_logs`)**:
   Signed in as verified `userA`, issuing `getDocs(collection(db, 'meal_logs'))` without `where('userId', '==', 'userA')`.
8. **Value Poisoning on Update (`/meal_logs/{logId}`)**:
   Owner updating `mealTime` to a 500KB string or invalid enum `"tengah_malam"`, or `multiplier` to `999`.
9. **Path Variable ID Poisoning (`/meal_logs/{200-char-junk-id}`)**:
   Creating a document with an ID exceeding 128 chars or containing spaces/symbols (`bad id!@#`).
10. **Client-Spoofed Timestamp (`/meal_logs/{logId}`)**:
    Creating a meal log with `createdAt: Timestamp.fromDate(new Date('2020-01-01'))` instead of `serverTimestamp()`.
11. **Orphaned Meal Log Create (`/meal_logs/{logId}`)**:
    Authenticated user without an existing `/users/{uid}` document attempting to create a `meal_logs` entry.
12. **Immutable Ownership Hijack on Update (`/weight_logs/{weightId}`)**:
    Updating `weight_logs/userA_2026-11-27` to change `userId` to `"userB"` or `dateKey` to `"2026-11-28"`.

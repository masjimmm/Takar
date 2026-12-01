/**
 * Phase 0 Security Test Specification for Takar Firestore Rules.
 * Verifies that all 12 "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: {
    uid: string;
    email: string;
    emailVerified: boolean;
  };
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_SECURITY_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Self-Admin Escalation on User Profile Create',
    collectionPath: 'users/userA',
    operation: 'create',
    actor: { uid: 'userA', email: 'usera@example.com', emailVerified: true },
    payload: {
      uid: 'userA',
      displayName: 'User A',
      email: 'usera@example.com',
      role: 'admin',
      targetCalories: 2000,
      mealReminderEnabled: false,
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "users create requires incoming().role == 'user' || isBootstrappedAdmin()",
  },
  {
    id: 2,
    name: 'Shadow Ghost Field Injection on MealLog Create',
    collectionPath: 'meal_logs/log_shadow_1',
    operation: 'create',
    actor: { uid: 'userA', email: 'usera@example.com', emailVerified: true },
    payload: {
      userId: 'userA',
      userName: 'User A',
      userEmail: 'usera@example.com',
      dateKey: '2026-11-27',
      mealTime: 'siang',
      foodId: 'nasi-putih',
      name: 'Nasi Putih',
      category: 'karbo',
      portion: '1 porsi (150g)',
      multiplier: 1,
      calories: 204,
      protein: 4.2,
      carbs: 44.5,
      fat: 0.4,
      loggedAt: '2026-11-27T05:00:00.000Z',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
      isVerified: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidMealLog enforces data.keys().hasOnly(...) strict allowlist',
  },
  {
    id: 3,
    name: 'Role Escalation via User Profile Update',
    collectionPath: 'users/userA',
    operation: 'update',
    actor: { uid: 'userA', email: 'usera@example.com', emailVerified: true },
    payload: { role: 'admin', updatedAt: 'REQUEST_TIME' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "users update requires affectedKeys().hasOnly(['displayName', 'targetCalories', 'mealReminderEnabled', 'updatedAt']) and incoming().role == existing().role",
  },
  {
    id: 4,
    name: 'Identity Spoofing on MealLog Create',
    collectionPath: 'meal_logs/log_spoof_1',
    operation: 'create',
    actor: { uid: 'userA', email: 'usera@example.com', emailVerified: true },
    payload: {
      userId: 'userB',
      userName: 'User B',
      userEmail: 'userb@example.com',
      dateKey: '2026-11-27',
      mealTime: 'sarapan',
      foodId: 'telur-rebus',
      name: 'Telur Rebus',
      category: 'lauk',
      portion: '1 butir',
      multiplier: 1,
      calories: 78,
      protein: 6.3,
      carbs: 0.6,
      fat: 5.3,
      loggedAt: '2026-11-27T01:00:00.000Z',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidMealLog requires data.userId == request.auth.uid && data.userEmail == request.auth.token.email',
  },
  {
    id: 5,
    name: 'Unverified Admin Email Spoof Attack',
    collectionPath: 'meal_logs',
    operation: 'list',
    actor: { uid: 'spoofAdmin', email: 'jimmyjuan0305@gmail.com', emailVerified: false },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() and isBootstrappedAdmin() both mandate request.auth.token.email_verified == true',
  },
  {
    id: 6,
    name: 'PII Blanket Read on Another User Profile',
    collectionPath: 'users/userB',
    operation: 'get',
    actor: { uid: 'userA', email: 'usera@example.com', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'users get strictly requires isOwner(userId) || isAdmin()',
  },
  {
    id: 7,
    name: 'Unscoped Collection List Scraping on MealLogs',
    collectionPath: 'meal_logs',
    operation: 'list',
    actor: { uid: 'userA', email: 'usera@example.com', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'meal_logs list explicitly evaluates existing().userId == request.auth.uid || isBootstrappedAdmin()',
  },
  {
    id: 8,
    name: 'Value Poisoning on MealLog Update',
    collectionPath: 'meal_logs/log_owned_1',
    operation: 'update',
    actor: { uid: 'userA', email: 'usera@example.com', emailVerified: true },
    payload: {
      mealTime: 'invalid_session_' + 'x'.repeat(500),
      multiplier: 999,
      updatedAt: 'REQUEST_TIME',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidMealLog wraps update and enforces mealTime enum & multiplier allowlist',
  },
  {
    id: 9,
    name: 'Path Variable ID Poisoning',
    collectionPath: 'meal_logs/' + 'a'.repeat(160),
    operation: 'create',
    actor: { uid: 'userA', email: 'usera@example.com', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "isValidId(logId) requires size() <= 128 && matches('^[a-zA-Z0-9_\\-]+$')",
  },
  {
    id: 10,
    name: 'Client-Forged Timestamp Injection',
    collectionPath: 'meal_logs/log_bad_time',
    operation: 'create',
    actor: { uid: 'userA', email: 'usera@example.com', emailVerified: true },
    payload: {
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'create requires incoming().createdAt == request.time && incoming().updatedAt == request.time',
  },
  {
    id: 11,
    name: 'Orphaned MealLog Create Without Registered UserProfile',
    collectionPath: 'meal_logs/log_orphan_1',
    operation: 'create',
    actor: { uid: 'ghostUser', email: 'ghost@example.com', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'create requires exists(/databases/$(database)/documents/users/$(request.auth.uid))',
  },
  {
    id: 12,
    name: 'Immutable Ownership & DateKey Hijack on WeightLog Update',
    collectionPath: 'weight_logs/userA_2026-11-27',
    operation: 'update',
    actor: { uid: 'userA', email: 'usera@example.com', emailVerified: true },
    payload: {
      userId: 'userB',
      dateKey: '2026-11-28',
      weightKg: 65,
      updatedAt: 'REQUEST_TIME',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "weight_logs update requires incoming().userId == existing().userId && incoming().dateKey == existing().dateKey && affectedKeys().hasOnly(['weightKg', 'userName', 'updatedAt'])",
  },
];

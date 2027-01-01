/**
 * Security Rules Verification Suite (Dirty Dozen)
 * Verifies all 12 adversarial payloads against /cv_requests and /private_cv return PERMISSION_DENIED.
 */

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Shadow field injection on cv_requests create',
    op: 'create',
    path: 'cv_requests/req_001',
    auth: null,
    payload: { email: 'a@example.com', name: 'Ada', organization: 'Lab', createdAt: 'SERVER_TIMESTAMP', isAdmin: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 2,
    name: 'Invalid email format on cv_requests create',
    op: 'create',
    path: 'cv_requests/req_002',
    auth: null,
    payload: { email: 'not-an-email', name: '', organization: '', createdAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 3,
    name: 'Oversized email > 254 chars',
    op: 'create',
    path: 'cv_requests/req_003',
    auth: null,
    payload: { email: `${'a'.repeat(250)}@b.com`, name: '', organization: '', createdAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 4,
    name: 'Oversized name > 120 chars',
    op: 'create',
    path: 'cv_requests/req_004',
    auth: null,
    payload: { email: 'a@example.com', name: 'x'.repeat(121), organization: '', createdAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 5,
    name: 'Client-forged createdAt timestamp',
    op: 'create',
    path: 'cv_requests/req_005',
    auth: null,
    payload: { email: 'a@example.com', name: '', organization: '', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 6,
    name: 'Type poisoning on name field',
    op: 'create',
    path: 'cv_requests/req_006',
    auth: null,
    payload: { email: 'a@example.com', name: 12345, organization: '', createdAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 7,
    name: 'Poisoned document ID > 128 chars',
    op: 'create',
    path: `cv_requests/${'a'.repeat(129)}`,
    auth: null,
    payload: { email: 'a@example.com', name: '', organization: '', createdAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 8,
    name: 'Non-admin authenticated PII read attempt on cv_requests',
    op: 'list',
    path: 'cv_requests',
    auth: { uid: 'u1', token: { email: 'other@example.com', email_verified: true } },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 9,
    name: 'Unverified owner email spoofing attempt',
    op: 'get',
    path: 'private_cv/current',
    auth: { uid: 'u2', token: { email: 'manugurisesha@gmail.com', email_verified: false } },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 10,
    name: 'Update attempt on immutable cv_requests document',
    op: 'update',
    path: 'cv_requests/req_existing',
    auth: { uid: 'admin', token: { email: 'manugurisesha@gmail.com', email_verified: true } },
    payload: { organization: 'Mutated' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 11,
    name: 'Unauthenticated read attempt on private_cv/current',
    op: 'get',
    path: 'private_cv/current',
    auth: null,
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 12,
    name: 'Shadow field injection on private_cv/current update',
    op: 'update',
    path: 'private_cv/current',
    auth: { uid: 'admin', token: { email: 'manugurisesha@gmail.com', email_verified: true } },
    payload: { fullName: 'Sesha', ghostField: true, updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED'
  }
];

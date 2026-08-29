const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveUserRole, DEFAULT_ADMIN_EMAIL } = require('../src/utils/adminRole');

test('default admin email is treated as admin role', () => {
  assert.equal(resolveUserRole('customer', DEFAULT_ADMIN_EMAIL), 'admin');
});

test('explicit admin role stays admin', () => {
  assert.equal(resolveUserRole('admin', 'someone@example.com'), 'admin');
});

test('normal customer remains customer', () => {
  assert.equal(resolveUserRole('customer', 'user@example.com'), 'customer');
});

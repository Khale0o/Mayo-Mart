import assert from 'node:assert/strict';
import test from 'node:test';

import { isDevelopmentLoginEnabled } from './api';
import { dispatchFilters, pricingValuesAreValid, statusLabel } from './ar';

void test('RTL dashboard labels hide internal states', () => {
  assert.equal(statusLabel.MANUAL_REVIEW, 'محتاج تدخل يدوي');
  assert.deepEqual(dispatchFilters, ['SEARCHING', 'MANUAL_REVIEW', 'ASSIGNED']);
});

void test('development admin login can never appear in production', () => {
  assert.equal(isDevelopmentLoginEnabled('true', 'production'), false);
  assert.equal(isDevelopmentLoginEnabled('true', 'development'), true);
});

void test('pricing validation rejects negative and invalid fee values', () => {
  assert.equal(pricingValuesAreValid({ baseFee: 25, perKilometer: 5 }), true);
  assert.equal(pricingValuesAreValid({ baseFee: -1 }), false);
  assert.equal(pricingValuesAreValid({ baseFee: Number.NaN }), false);
});

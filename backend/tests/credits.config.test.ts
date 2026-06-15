import assert from 'assert';
import { CREDIT_COSTS } from '../src/config/credits.config';

// Giá phải khớp bảng usageRows trong frontend/src/app/components/PricingPage.tsx
assert.equal(CREDIT_COSTS.ANALYZE_DOCUMENT, 2);
assert.equal(CREDIT_COSTS.GENERATE_ENGLISH_SET, 1);
assert.equal(CREDIT_COSTS.GENERATE_QA, 3);
assert.equal(CREDIT_COSTS.START_DEFENSE, 5);

for (const [k, v] of Object.entries(CREDIT_COSTS)) {
  assert.ok(Number.isInteger(v) && v > 0, `cost cho ${k} phải là số nguyên dương`);
}

console.log('credits.config tests passed');

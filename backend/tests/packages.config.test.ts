import assert from 'assert';
import { CREDIT_PACKAGES, getPackage } from '../src/config/packages.config';

// Giá/credits phải khớp PricingPage.tsx (nguồn sự thật phía server)
assert.equal(CREDIT_PACKAGES['fast'].amount, 39000);
assert.equal(CREDIT_PACKAGES['fast'].credits, 15);
assert.equal(CREDIT_PACKAGES['standard'].amount, 59000);
assert.equal(CREDIT_PACKAGES['standard'].credits, 30);
assert.equal(CREDIT_PACKAGES['student-pro'].amount, 149000);
assert.equal(CREDIT_PACKAGES['student-pro'].credits, 120);
assert.equal(CREDIT_PACKAGES['group'].amount, 299000);
assert.equal(CREDIT_PACKAGES['group'].credits, 350);

// getPackage trả về gói kèm id, null cho id lạ
const pkg = getPackage('fast');
assert.ok(pkg);
assert.equal(pkg!.id, 'fast');
assert.equal(pkg!.amount, 39000);
assert.equal(getPackage('starter'), null); // gói free không mua được
assert.equal(getPackage('hacker'), null);

// PayOS giới hạn description 25 ký tự
for (const id of Object.keys(CREDIT_PACKAGES)) {
  assert.ok(`NAP CREDIT ${id}`.length <= 25, `description cho ${id} quá 25 ký tự`);
}

console.log('packages.config tests passed');

import assert from 'assert';
import { checkoutSchema } from '../src/validators/payment.validator';

assert.equal(checkoutSchema.safeParse({ packageId: 'fast' }).success, true);
assert.equal(checkoutSchema.safeParse({ packageId: 'standard' }).success, true);
assert.equal(checkoutSchema.safeParse({ packageId: 'student-pro' }).success, true);
assert.equal(checkoutSchema.safeParse({ packageId: 'group' }).success, true);
assert.equal(checkoutSchema.safeParse({ packageId: 'starter' }).success, false);
assert.equal(checkoutSchema.safeParse({ packageId: '' }).success, false);
assert.equal(checkoutSchema.safeParse({}).success, false);
assert.equal(checkoutSchema.safeParse({ packageId: 'fast', amount: 1 }).success, true); // field thừa bị strip bởi zod object mặc định

console.log('payment.validator tests passed');

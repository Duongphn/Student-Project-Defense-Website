import assert from 'assert';
import { visitBeaconSchema } from '../src/validators/visit.validator';

// valid: minimum 8-char visitorId
assert.equal(visitBeaconSchema.safeParse({ visitorId: 'abcd1234' }).success, true);
// too short (<8)
assert.equal(visitBeaconSchema.safeParse({ visitorId: 'short' }).success, false);
// illegal characters
assert.equal(visitBeaconSchema.safeParse({ visitorId: 'has space!' }).success, false);
// too long (>64)
assert.equal(visitBeaconSchema.safeParse({ visitorId: 'a'.repeat(65) }).success, false);
// full valid payload (UUID-shaped visitorId + optional fields)
assert.equal(
  visitBeaconSchema.safeParse({
    visitorId: '550e8400-e29b-41d4-a716-446655440000',
    path: '/pricing',
    referrer: 'https://google.com',
    userId: '507f1f77bcf86cd799439011',
  }).success,
  true
);
// path over the length cap
assert.equal(
  visitBeaconSchema.safeParse({ visitorId: 'abcd1234', path: 'x'.repeat(513) }).success,
  false
);

console.log('visit.validator tests passed');

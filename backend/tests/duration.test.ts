import { parseDurationToMs } from '../src/utils/duration';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok -', msg);
}

function main() {
  console.log('parseDurationToMs:');
  assert(parseDurationToMs('7d') === 7 * 24 * 60 * 60 * 1000, '7d → 7 days in ms');
  assert(parseDurationToMs('24h') === 24 * 60 * 60 * 1000, '24h → 24 hours in ms');
  assert(parseDurationToMs('30m') === 30 * 60 * 1000, '30m → 30 minutes in ms');
  assert(parseDurationToMs('3600s') === 3600 * 1000, '3600s → seconds in ms');
  assert(parseDurationToMs('900') === 900 * 1000, 'bare number → seconds');
  assert(parseDurationToMs('garbage', 1234) === 1234, 'invalid → fallback');
  assert(parseDurationToMs('', 5000) === 5000, 'empty → fallback');

  console.log('\nALL DURATION TESTS PASSED');
}

main();

import assert from 'assert';
import { withTimeout, sleep } from '../src/utils/genaiFiles';

(async () => {
  // resolves a fast promise unchanged
  const r = await withTimeout(Promise.resolve('ok'), 1000, 'fast');
  assert.equal(r, 'ok');

  // rejects when the inner promise is slower than the timeout
  let threw = false;
  try {
    await withTimeout(sleep(60).then(() => 'late'), 10, 'slow op');
  } catch (e: any) {
    threw = true;
    assert.ok(/timed out/.test(e.message), 'message should mention timeout');
  }
  assert.ok(threw, 'withTimeout must reject on timeout');

  console.log('genaiFiles tests passed');
})();

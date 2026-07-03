import assert from 'assert';
import { withRetry } from '../src/utils/retry';

// withTimeout (utils/genaiFiles) ném message dạng "<label> timed out after <ms>ms".
// Regression: /timeout/i KHÔNG khớp "timed out" → timeout từng không được retry.
(async () => {
  // "timed out" là lỗi tạm thời → được retry và thành công ở lần 2.
  {
    let calls = 0;
    const result = await withRetry(
      async () => {
        calls++;
        if (calls === 1) throw new Error('gemini generateContent timed out after 90000ms');
        return 'ok';
      },
      { backoffMs: [1] },
    );
    assert.equal(result, 'ok');
    assert.equal(calls, 2, `"timed out" phải được retry (calls=${calls})`);
  }

  // "timeout" (không khoảng trắng) vẫn được retry như trước.
  {
    let calls = 0;
    await withRetry(
      async () => {
        calls++;
        if (calls === 1) throw new Error('Request timeout');
        return 'ok';
      },
      { backoffMs: [1] },
    );
    assert.equal(calls, 2, '"timeout" phải được retry');
  }

  // Lỗi không tạm thời (INVALID_ARGUMENT) → KHÔNG retry, ném ngay.
  {
    let calls = 0;
    await assert.rejects(
      withRetry(
        async () => {
          calls++;
          throw new Error('INVALID_ARGUMENT: bad prompt');
        },
        { backoffMs: [1] },
      ),
      /INVALID_ARGUMENT/,
    );
    assert.equal(calls, 1, 'lỗi không tạm thời không được retry');
  }

  console.log('retry tests passed');
})();

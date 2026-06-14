import assert from 'assert';

// Đặt env TRƯỚC khi import service (env.ts parse process.env lúc import;
// dotenv không ghi đè biến đã có sẵn).
process.env.VIETQR_CALLBACK_USERNAME = 'cb-user';
process.env.VIETQR_CALLBACK_PASSWORD = 'cb-pass';
process.env.VIETQR_CALLBACK_TOKEN_SECRET = 'test-secret-for-vietqr-callback-token';

async function main() {
  const vietqr = await import('../src/services/vietqr.service');

  assert.equal(vietqr.isCallbackConfigured(), true);

  // ── Basic auth: VietQR xin token ──
  const goodBasic = 'Basic ' + Buffer.from('cb-user:cb-pass').toString('base64');
  assert.equal(vietqr.verifyCallbackBasicAuth(goodBasic), true);
  assert.equal(
    vietqr.verifyCallbackBasicAuth('Basic ' + Buffer.from('cb-user:wrong').toString('base64')),
    false,
    'sai password phải bị từ chối'
  );
  assert.equal(vietqr.verifyCallbackBasicAuth(undefined), false);
  assert.equal(vietqr.verifyCallbackBasicAuth('Bearer abc'), false, 'sai scheme phải bị từ chối');

  // ── Bearer token: VietQR gọi transaction-sync ──
  const issued = vietqr.signCallbackToken();
  assert.equal(issued.token_type, 'Bearer');
  assert.ok(issued.expires_in > 0);
  assert.equal(vietqr.verifyCallbackToken(`Bearer ${issued.access_token}`), true);
  assert.equal(vietqr.verifyCallbackToken(`Bearer ${issued.access_token}x`), false, 'token sửa đổi phải bị từ chối');
  assert.equal(vietqr.verifyCallbackToken('Bearer not-a-jwt'), false);
  assert.equal(vietqr.verifyCallbackToken(undefined), false);
  assert.equal(vietqr.verifyCallbackToken(issued.access_token), false, 'thiếu prefix Bearer phải bị từ chối');

  console.log('vietqr.callback tests passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

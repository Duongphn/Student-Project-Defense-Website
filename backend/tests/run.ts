/**
 * Aggregate test runner.
 *
 * Chạy toàn bộ các file tests/*.test.ts, mỗi file trong một process ts-node
 * riêng (giống các script `test:*` lẻ trong package.json) để tránh va chạm
 * trạng thái global, top-level await và process.exit giữa các test.
 *
 * Cách dùng:
 *   ts-node tests/run.ts            # chạy tất cả (cần MongoDB cho test integration)
 *   ts-node tests/run.ts --unit     # chỉ chạy unit test thuần (không cần DB)
 *   ts-node tests/run.ts --db       # chỉ chạy test cần MongoDB
 */
import { spawnSync } from 'child_process';
import { readdirSync } from 'fs';
import path from 'path';

const TESTS_DIR = __dirname;

// Các test cần một MongoDB đang chạy ở 127.0.0.1:27017.
const DB_TESTS = new Set(['credit.service.test.ts', 'payment.service.test.ts', 'visit.service.test.ts', 'adminVisits.test.ts', 'adminTransactions.test.ts']);

// Giới hạn buffer output mỗi test. Mặc định của spawnSync chỉ 1 MiB — test in
// nhiều log sẽ bị Node giết (status=null) và báo FAIL oan; nới rộng để tránh.
const MAX_BUFFER = 64 * 1024 * 1024; // 64 MiB

const mode = process.argv[2]; // undefined | '--unit' | '--db'

const allFiles = readdirSync(TESTS_DIR)
  .filter((f) => f.endsWith('.test.ts'))
  .sort();

const files = allFiles.filter((f) => {
  if (mode === '--unit') return !DB_TESTS.has(f);
  if (mode === '--db') return DB_TESTS.has(f);
  return true;
});

if (files.length === 0) {
  console.error(`Không có test nào khớp mode "${mode ?? 'all'}".`);
  process.exit(1);
}

const label = mode === '--unit' ? 'unit' : mode === '--db' ? 'db' : 'all';
console.log(`\n▶ Chạy ${files.length} test (${label})\n`);

const failed: string[] = [];
const start = Date.now();

for (const file of files) {
  const full = path.join(TESTS_DIR, file);
  process.stdout.write(`• ${file} ... `);
  const t0 = Date.now();
  const res = spawnSync(process.execPath, ['-r', 'ts-node/register', full], {
    stdio: ['ignore', 'pipe', 'pipe'],
    cwd: path.resolve(TESTS_DIR, '..'),
    env: process.env,
    maxBuffer: MAX_BUFFER,
  });
  const ms = Date.now() - t0;

  if (res.status === 0) {
    console.log(`PASS (${ms}ms)`);
  } else {
    console.log(`FAIL (${ms}ms)`);
    failed.push(file);
    // In nguyên output để dễ debug khi fail.
    if (res.stdout?.length) process.stdout.write(res.stdout.toString());
    if (res.stderr?.length) process.stderr.write(res.stderr.toString());
    // status===null khi process bị kill (signal) hoặc spawn lỗi (ENOENT, vượt
    // maxBuffer...). Lúc này stdout/stderr thường rỗng nên in lý do ra để debug.
    if (res.signal) console.error(`  ↳ process bị kill bởi signal ${res.signal}`);
    if (res.error) console.error(`  ↳ lỗi spawn: ${res.error.message}`);
  }
}

const totalMs = Date.now() - start;
console.log(
  `\n${failed.length === 0 ? '✓' : '✗'} ${files.length - failed.length}/${files.length} passed in ${totalMs}ms`
);

if (failed.length > 0) {
  console.error(`\nTest thất bại:\n  - ${failed.join('\n  - ')}`);
  process.exit(1);
}

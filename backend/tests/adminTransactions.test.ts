import assert from 'assert';
import mongoose from 'mongoose';
import { PaymentOrder } from '../src/models/PaymentOrder';
import { User } from '../src/models/User';
import { AdminService } from '../src/services/admin.service';

const TEST_DB = 'mongodb://127.0.0.1:27017/thesiscore_admintx_test';

async function main() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();

  const user = await User.create({ name: 'Payer', email: 'payer@test.local', password: 'password123' });
  await PaymentOrder.create([
    { userId: user._id, orderCode: 1001, packageId: 'fast', amount: 39000, credits: 15, status: 'paid', creditsAwarded: true, paidAt: new Date() },
    { userId: user._id, orderCode: 1002, packageId: 'standard', amount: 59000, credits: 30, status: 'pending' },
    { userId: user._id, orderCode: 1003, packageId: 'group', amount: 299000, credits: 350, status: 'paid', creditsAwarded: true, paidAt: new Date() },
  ]);

  const all = await AdminService.getTransactions({ page: 1, limit: 10, status: 'all', sort: 'newest' });
  assert.equal(all.total, 3, '3 orders total');
  assert.equal(all.transactions.length, 3);
  assert.equal(all.transactions[0].userEmail, 'payer@test.local', 'user joined');
  assert.ok(all.transactions.some((t: any) => t.packageName === 'Cấp Tốc'), 'package name mapped from config');
  assert.equal(all.summary.totalRevenue, 39000 + 299000, 'revenue = sum of paid');
  assert.equal(all.summary.paidCount, 2);
  assert.equal(all.summary.pendingCount, 1);

  const paidOnly = await AdminService.getTransactions({ page: 1, limit: 10, status: 'paid', sort: 'newest' });
  assert.equal(paidOnly.total, 2, 'status filter narrows the list');
  assert.equal(paidOnly.summary.totalRevenue, 338000, 'revenue stays over ALL paid regardless of filter');

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  console.log('admin.getTransactions tests passed');
}

main().catch((err) => { console.error(err); process.exit(1); });

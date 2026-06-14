import assert from 'assert';
import mongoose from 'mongoose';
import { User } from '../src/models/User';
import { PaymentOrder, ORDER_PENDING_TTL_MS } from '../src/models/PaymentOrder';
import {
  createPendingOrder,
  settlePaidOrder,
  expireStaleOrder,
} from '../src/services/payment.service';

const TEST_DB = 'mongodb://127.0.0.1:27017/thesiscore_payment_test';

async function main() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();

  const user = await User.create({
    name: 'Test Payer',
    email: 'payer@test.local',
    password: 'password123',
  });
  assert.equal(user.credits, 10, 'user mới phải có 10 credits (gói Trải nghiệm)');

  // ── createPendingOrder ──
  const order = await createPendingOrder(String(user._id), 'fast');
  assert.equal(order.status, 'pending');
  assert.equal(order.amount, 39000);
  assert.equal(order.credits, 15);
  assert.ok(Number.isSafeInteger(order.orderCode));

  // packageId lạ → throw
  await assert.rejects(() => createPendingOrder(String(user._id), 'starter'));

  // ── settlePaidOrder: happy path ──
  const r1 = await settlePaidOrder(order.orderCode, { amount: 39000, reference: 'FT123' });
  assert.equal(r1, 'awarded');
  const u1 = await User.findById(user._id);
  assert.equal(u1!.credits, 25, '10 ban đầu + 15 từ gói fast');
  const o1 = await PaymentOrder.findOne({ orderCode: order.orderCode });
  assert.equal(o1!.status, 'paid');
  assert.equal(o1!.payosTransactionId, 'FT123');
  assert.ok(o1!.paidAt);

  // ── idempotent: webhook lặp lại không cộng đôi ──
  const r2 = await settlePaidOrder(order.orderCode, { amount: 39000, reference: 'FT123' });
  assert.equal(r2, 'already-settled');
  const u2 = await User.findById(user._id);
  assert.equal(u2!.credits, 25, 'không được cộng đôi');

  // ── amount lệch → không cộng, đơn giữ pending để đối soát ──
  const order2 = await createPendingOrder(String(user._id), 'standard');
  const r3 = await settlePaidOrder(order2.orderCode, { amount: 1000, reference: 'FT999' });
  assert.equal(r3, 'amount-mismatch');
  const u3 = await User.findById(user._id);
  assert.equal(u3!.credits, 25);
  const o2 = await PaymentOrder.findOne({ orderCode: order2.orderCode });
  assert.equal(o2!.status, 'pending');

  // ── crash-recovery: đơn paid nhưng creditsAwarded=false (crash trước $inc) ──
  // Mô phỏng bản cũ crash giữa claim và $inc: status=paid, creditsAwarded=false.
  const order6 = await createPendingOrder(String(user._id), 'fast');
  await PaymentOrder.collection.updateOne(
    { orderCode: order6.orderCode },
    { $set: { status: 'paid', creditsAwarded: false } }
  );
  const creditsBeforeRecovery = (await User.findById(user._id))!.credits;
  // retry phải cộng bù credits (không trả 'already-settled') vì credits chưa được cộng.
  const r6 = await settlePaidOrder(order6.orderCode, { amount: order6.amount, reference: 'FT666' });
  assert.equal(r6, 'awarded', 'đơn paid-nhưng-chưa-cộng-credits phải cộng bù khi retry');
  const u6 = await User.findById(user._id);
  assert.equal(u6!.credits, creditsBeforeRecovery + order6.credits, 'credits được cộng bù sau crash');
  // gọi lại lần nữa → idempotent, không cộng đôi.
  const r6b = await settlePaidOrder(order6.orderCode, { amount: order6.amount, reference: 'FT666' });
  assert.equal(r6b, 'already-settled');
  const u6b = await User.findById(user._id);
  assert.equal(u6b!.credits, creditsBeforeRecovery + order6.credits, 'không cộng đôi sau recovery');

  // ── orderCode không tồn tại ──
  const r4 = await settlePaidOrder(424242, { amount: 39000, reference: 'FTX' });
  assert.equal(r4, 'not-found');

  // ── expireStaleOrder: đơn pending quá TTL → expired ──
  const order3 = await createPendingOrder(String(user._id), 'fast');
  await PaymentOrder.collection.updateOne(
    { orderCode: order3.orderCode },
    { $set: { createdAt: new Date(Date.now() - ORDER_PENDING_TTL_MS - 1000) } }
  );
  const stale = await PaymentOrder.findOne({ orderCode: order3.orderCode });
  const expired = await expireStaleOrder(stale!);
  assert.equal(expired.status, 'expired');

  // đơn pending còn hạn → giữ nguyên
  const order4 = await createPendingOrder(String(user._id), 'fast');
  const fresh = await PaymentOrder.findOne({ orderCode: order4.orderCode });
  const still = await expireStaleOrder(fresh!);
  assert.equal(still.status, 'pending');

  // đơn đã paid thì expireStaleOrder không đụng tới
  const paidOrder = await PaymentOrder.findOne({ orderCode: order.orderCode });
  const untouched = await expireStaleOrder(paidOrder!);
  assert.equal(untouched.status, 'paid');

  // ── settlePaidOrder trên đơn đã expired → 'not-pending', không cộng credits ──
  const order5 = await createPendingOrder(String(user._id), 'fast');
  await PaymentOrder.collection.updateOne(
    { orderCode: order5.orderCode },
    { $set: { createdAt: new Date(Date.now() - ORDER_PENDING_TTL_MS - 1000) } }
  );
  const staleOrder5 = await PaymentOrder.findOne({ orderCode: order5.orderCode });
  const expiredOrder5 = await expireStaleOrder(staleOrder5!);
  assert.equal(expiredOrder5.status, 'expired');

  const creditsBefore = (await User.findById(user._id))!.credits;
  const r5 = await settlePaidOrder(order5.orderCode, { amount: order5.amount, reference: 'FT555' });
  assert.equal(r5, 'not-pending');
  const u5 = await User.findById(user._id);
  assert.equal(u5!.credits, creditsBefore, 'credits không thay đổi khi settle đơn không pending');

  await mongoose.disconnect();
  console.log('payment.service tests passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

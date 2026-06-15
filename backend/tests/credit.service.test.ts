import assert from 'assert';
import mongoose from 'mongoose';
import { User } from '../src/models/User';
import { assertSufficient, charge } from '../src/services/credit.service';
import { ApiError } from '../src/utils/ApiError';

const TEST_DB = 'mongodb://127.0.0.1:27017/thesiscore_credit_test';

async function main() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();

  const user = await User.create({ name: 'U', email: 'u@test.local', password: 'password123' });
  assert.equal(user.credits, 10);
  const admin = await User.create({ name: 'A', email: 'a@test.local', password: 'password123', isAdmin: true, credits: 0 });

  // assertSufficient
  assertSufficient(user, 5);
  assert.throws(() => assertSufficient(user, 20), (e: any) => e instanceof ApiError && e.statusCode === 402);
  assertSufficient(admin, 999);

  // charge happy path
  const r1 = await charge(user._id, 3, false);
  assert.equal(r1, 7, 'trừ 3 từ 10 còn 7');
  const u1 = await User.findById(user._id);
  assert.equal(u1!.credits, 7);

  // charge admin: không đổi
  const ra = await charge(admin._id, 5, true);
  assert.equal(ra, 0);
  const a1 = await User.findById(admin._id);
  assert.equal(a1!.credits, 0);

  // guard $gte
  await User.updateOne({ _id: user._id }, { credits: 2 });
  const r2 = await charge(user._id, 5, false);
  assert.equal(r2, 2);
  const u2 = await User.findById(user._id);
  assert.equal(u2!.credits, 2);

  // race
  await User.updateOne({ _id: user._id }, { credits: 5 });
  const [c1, c2] = await Promise.all([charge(user._id, 5, false), charge(user._id, 5, false)]);
  const u3 = await User.findById(user._id);
  assert.equal(u3!.credits, 0, 'đúng một charge trừ thành công: 5 → 0 (không trừ đôi)');
  assert.ok(u3!.credits >= 0, 'số dư không bao giờ âm dù đua nhau');
  assert.ok(c1 >= 0 && c2 >= 0, 'charge không trả số âm');

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  console.log('credit.service tests passed');
}

main().catch((e) => { console.error(e); process.exit(1); });

import assert from 'assert';
import mongoose from 'mongoose';
import { Visit } from '../src/models/Visit';
import { AdminService } from '../src/services/admin.service';

const TEST_DB = 'mongodb://127.0.0.1:27017/thesiscore_adminvisits_test';

async function main() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();

  await Visit.create([
    { visitorId: 'v1' },
    { visitorId: 'v1' },
    { visitorId: 'v2', userId: new mongoose.Types.ObjectId() },
  ]);

  const stats = await AdminService.getVisits('all');
  assert.equal(stats.totalVisits, 3, '3 total visits');
  assert.equal(stats.uniqueVisitors, 2, '2 unique visitors');
  assert.equal(stats.loggedInVisits, 1, '1 logged-in visit');
  assert.equal(stats.anonymousVisits, 2, '2 anonymous visits');
  assert.ok(Array.isArray(stats.trend) && stats.trend.length === 7, 'trend has 7 days');

  const today = stats.trend[6];
  assert.equal(today.visits, 3, "today's bucket has all 3 seeded visits");
  assert.equal(today.unique, 2, "today's bucket has 2 unique visitors");
  const trendTotal = stats.trend.reduce((sum: number, d: any) => sum + d.visits, 0);
  assert.equal(trendTotal, 3, 'all seeded visits fall within the 7-day window');

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  console.log('admin.getVisits tests passed');
}

main().catch((err) => { console.error(err); process.exit(1); });

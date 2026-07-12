import assert from 'assert';
import mongoose from 'mongoose';
import { Visit } from '../src/models/Visit';
import { recordVisit } from '../src/services/visit.service';

const TEST_DB = 'mongodb://127.0.0.1:27017/thesiscore_visit_test';

async function main() {
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();

  await recordVisit({ visitorId: 'visitor-aaa', path: '/', userAgent: 'test-agent' });
  await recordVisit({ visitorId: 'visitor-aaa', path: '/pricing' }); // same visitor, 2nd visit
  await recordVisit({ visitorId: 'visitor-bbb', userId: '507f1f77bcf86cd799439011' });
  await recordVisit({ visitorId: 'visitor-ccc', userId: 'not-an-objectid' }); // invalid → anonymous

  const total = await Visit.countDocuments();
  assert.equal(total, 4, '4 visits inserted');

  const withUser = await Visit.countDocuments({ userId: { $ne: null } });
  assert.equal(withUser, 1, 'only the valid ObjectId attaches userId');

  const distinct = await Visit.distinct('visitorId');
  assert.equal(distinct.length, 3, '3 unique visitors');

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  console.log('visit.service tests passed');
}

main().catch((err) => { console.error(err); process.exit(1); });

import { buildVocabMutationFilter } from '../src/controllers/english.controller';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok -', msg);
}

function main() {
  console.log('buildVocabMutationFilter:');
  // These assert the filter SHAPE only. At query time Mongoose casts string and
  // ObjectId values for _id/createdBy, so plain string fixtures are sufficient here.

  const ownerId = '64b000000000000000000001';
  const itemId = '64b0000000000000000000ff';

  const nonAdmin = buildVocabMutationFilter(itemId, { _id: ownerId, isAdmin: false } as any);
  assert(nonAdmin._id === itemId, 'non-admin filter targets the item id');
  assert(nonAdmin.createdBy === ownerId, 'non-admin filter scopes to createdBy');

  const admin = buildVocabMutationFilter(itemId, { _id: ownerId, isAdmin: true } as any);
  assert(admin._id === itemId, 'admin filter targets the item id');
  assert(!('createdBy' in admin), 'admin filter has no createdBy scope (can edit any)');

  // Seeded vocab has no createdBy field; a non-admin filter always constrains
  // createdBy, so seeded items can never match → immutable for non-admins.
  assert('createdBy' in nonAdmin, 'non-admin filter always constrains createdBy (seeded vocab immutable)');

  console.log('\nALL VOCAB-AUTH TESTS PASSED');
}

main();

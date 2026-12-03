import assert from 'node:assert/strict';
import test from 'node:test';
import { parseReviewArgs } from '../scripts/review-utils.mjs';

test('parses a valid approval', () => {
  assert.deepEqual(parseReviewArgs(['1', 'approve']), {
    id: '1', decision: 'APPROVED', reason: null
  });
});

test('parses a rejection with a reason', () => {
  assert.deepEqual(parseReviewArgs(['12', 'reject', 'Quantity mismatch']), {
    id: '12', decision: 'REJECTED', reason: 'Quantity mismatch'
  });
});

test('rejects missing/invalid order IDs and decisions', () => {
  for (const args of [[], ['0', 'approve'], ['abc', 'approve'], ['1', 'other'], ['9223372036854775808', 'approve']]) {
    assert.throws(() => parseReviewArgs(args));
  }
});

test('requires rejection reason and caps its length', () => {
  assert.throws(() => parseReviewArgs(['1', 'reject']));
  assert.throws(() => parseReviewArgs(['1', 'reject', '  ']));
  assert.throws(() => parseReviewArgs(['1', 'reject', 'X'.repeat(501)]));
});

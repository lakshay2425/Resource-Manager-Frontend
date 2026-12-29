import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeLease, canSeeDraft, classifySyncError, classifySyncResponse,
  normalizedDraftFields, recoverDraft, validateDraft, validSharedLink,
} from '../src/utilis/sharedDraftRules.js';

test('accepts only HTTP(S) resources without embedded credentials or oversized URLs', () => {
  for (const link of ['https://example.test?q=1', 'http://localhost:1234/a']) {
    assert.equal(validSharedLink(link), true);
  }
  for (const link of ['example.test', 'javascript:alert(1)', 'file:///etc/passwd',
    'https://user:pass@example.test', 'https://example.test/a b', 'https://example.test/' + 'a'.repeat(2050)]) {
    assert.equal(validSharedLink(link), false);
  }
  assert.equal(validateDraft({ name: '', link: 'https://example.test' }, { complete: false }), '');
  assert.match(validateDraft({ name: '', link: 'https://example.test' }), /5 and 100/);
  assert.equal(validateDraft({ name: ' Useful link ', link: ' https://example.test ' }), '');
  assert.deepEqual(normalizedDraftFields({ name: ' Link ', link: ' https://example.test ' }),
    { name: 'Link', link: 'https://example.test' });
});

test('guest drafts are visible for explicit claim; owned drafts only to their account', () => {
  assert.equal(canSeeDraft({ ownerId: null }, null), true);
  assert.equal(canSeeDraft({ ownerId: null }, 'alice'), true);
  assert.equal(canSeeDraft({ ownerId: 'alice' }, 'alice'), true);
  assert.equal(canSeeDraft({ ownerId: 'alice' }, null), false);
  assert.equal(canSeeDraft({ ownerId: 'alice' }, 'bob'), false);
});

test('interrupted sync becomes retryable with original key and frozen payload', () => {
  const draft = { id: 'id', key: 'key', ownerId: 'alice', name: 'Some link',
    link: 'https://example.test', status: 'syncing', leaseId: 'lease', leaseUntil: 100,
    revision: 7, uncertain: false };
  assert.equal(activeLease(draft, 99), true);
  assert.equal(recoverDraft(draft, 99), draft);
  const recovered = recoverDraft(draft, 100);
  assert.equal(recovered.status, 'failed');
  assert.equal(recovered.uncertain, true);
  assert.equal(recovered.key, draft.key);
  assert.equal(recovered.name, draft.name);
  assert.equal(recovered.leaseId, null);
  assert.equal(recovered.revision, 8);
});

test('only exact dedicated API create or replay responses confirm a sync', () => {
  assert.equal(classifySyncResponse({status: 201, data: {id: 'id', replayed: false}}), true);
  assert.equal(classifySyncResponse({status: 200, data: {id: 'id', replayed: true}}), true);
  for (const result of [
    {status: 201, data: {id: 'id'}}, {status: 200, data: {id: 'id', replayed: false}},
    {status: 201, data: {replayed: false}}, {status: 404, data: {}},
  ]) assert.equal(classifySyncResponse(result), false);
});

test('typed duplicate conflict carries only needed fields; unknown responses remain uncertain', () => {
  const duplicate = classifySyncError({response: {status: 409, data: {
    code: 'RESOURCE_DUPLICATE',
    conflictingResource: {id: 'saved', name: 'Saved link', sourceLink: 'https://example.test',
      status: 'public', secret: 'not stored'},
  }}});
  assert.equal(duplicate.status, 'conflict');
  assert.equal(duplicate.uncertain, false);
  assert.deepEqual(duplicate.conflict, {id: 'saved', name: 'Saved link',
    sourceLink: 'https://example.test', status: 'public'});
  assert.equal(classifySyncError({response: {status: 409, data: {code: 'ACCOUNT_CHANGED'}}}).uncertain, false);
  assert.equal(classifySyncError({response: {status: 409, data: {code: 'IDEMPOTENCY_PAYLOAD_MISMATCH'}}}).status, 'conflict');
  assert.equal(classifySyncError({response: {status: 429}}).uncertain, false);
  for (const error of [null, {response: {status: 500}}, {response: {status: 409, data: {}}}]) {
    assert.equal(classifySyncError(error).uncertain, true);
  }
});

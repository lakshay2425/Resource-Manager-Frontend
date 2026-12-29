import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildListParams, createCursorList, normalizeListPage,
} from '../src/utilis/cursorList.js';

const page = (ids, nextCursor = null, availableTags = undefined) => ({
  items: ids.map((_id) => ({ _id })),
  nextCursor,
  hasMore: nextCursor !== null,
  availableTags,
});

function fixture() {
  let time = 0;
  let timerId = 0;
  const timers = new Map();
  const requests = [];
  const list = createCursorList({
    now: () => time,
    schedule(fn, delay) {
      const id = ++timerId;
      timers.set(id, { fn, at: time + delay });
      return id;
    },
    clearScheduled: (id) => timers.delete(id),
    fetchPage(criteria) {
      return new Promise((resolve, reject) => requests.push({ ...criteria, resolve, reject }));
    },
  });
  function tick(ms) {
    const target = time + ms;
    while (true) {
      const next = [...timers.entries()].sort(([, a], [, b]) => a.at - b.at)[0];
      if (!next || next[1].at > target) break;
      time = next[1].at;
      timers.delete(next[0]);
      next[1].fn();
    }
    time = target;
  }
  return { list, tick, requests, snapshot: list.getSnapshot };
}
const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

test('serializes literal query keywords, repeated tags and opaque cursor separately', () => {
  const params = buildListParams({ search: '  A&B%  ', status: 'private', tags: ['two words', '#x'], cursor: 'a+/=' });
  assert.equal(params.get('search'), 'A&B%');
  assert.deepEqual(params.getAll('tags'), ['two words', '#x']);
  assert.equal(params.get('status'), 'private');
  assert.equal(params.get('cursor'), 'a+/=');
  assert.equal(buildListParams({}).toString(), '');
});

test('preserves every existing list array shape and validates pagination envelope', () => {
  for (const field of ['data', 'collections', 'bookMarkedResouces']) {
    const value = [{ id: 'original' }];
    assert.deepEqual(normalizeListPage({ [field]: value, hasMore: true, nextCursor: 'opaque', availableTags: ['tag'] }, field), {
      items: value, hasMore: true, nextCursor: 'opaque', availableTags: ['tag'],
    });
    assert.deepEqual(normalizeListPage({ [field]: [], hasMore: false, nextCursor: null }, field), {
      items: [], hasMore: false, nextCursor: null, availableTags: undefined,
    });
    assert.throws(() => normalizeListPage({ [field]: [], hasMore: true, nextCursor: null }, field));
    assert.throws(() => normalizeListPage({ [field]: [] }, field));
  }
});

test('search aborts current request immediately and debounces the latest keystroke', async () => {
  const { list, requests, tick, snapshot } = fixture();
  list.start();
  assert.equal(requests.length, 1);
  list.setSearch('p');
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(snapshot().loading, true);
  tick(300);
  list.setSearch('post');
  tick(499);
  assert.equal(requests.length, 1);
  tick(1);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].search, 'post');
  requests[1].resolve(page(['right']));
  await settle();
  requests[0].resolve(page(['stale']));
  await settle();
  assert.deepEqual(snapshot().items, [{ _id: 'right' }]);
});

test('status and multiple selected tags apply immediately and reset cursor', async () => {
  const { list, requests, snapshot } = fixture();
  list.start();
  requests[0].resolve(page(['a'], 'next', ['x', 'y', 'x']));
  await settle();
  assert.deepEqual(snapshot().availableTags, ['x', 'y']);
  list.loadMore();
  assert.equal(requests[1].cursor, 'next');
  list.setSearch('search term');
  list.setStatus('private');
  assert.equal(requests[1].signal.aborted, true);
  assert.equal(requests[2].search, 'search term');
  assert.equal(requests[2].cursor, null);
  assert.equal(requests[2].status, 'private');
  list.toggleTag('x');
  list.toggleTag('y');
  assert.equal(requests[3].signal.aborted, true);
  assert.deepEqual(requests[4].tags, ['x', 'y']);
  assert.deepEqual(snapshot().items, []);
  assert.deepEqual(snapshot().availableTags, ['x', 'y']);
  list.clearFilters();
  assert.deepEqual(requests[5].tags, []);
  assert.equal(requests[5].status, '');
  assert.equal(requests[5].search, '');
  requests[1].resolve(page(['stale']));
  await settle();
  assert.deepEqual(snapshot().items, []);
  requests[5].resolve(page(['new']));
  await settle();
  assert.deepEqual(snapshot().items, [{ _id: 'new' }]);
});

test('Load more throttles repeated invocations, prevents in-flight duplicates and deduplicates results', async () => {
  const { list, requests, snapshot, tick } = fixture();
  list.start();
  requests[0].resolve(page(['a', 'b'], 'c1', ['one']));
  await settle();
  list.loadMore();
  list.loadMore();
  tick(1000);
  list.loadMore();
  assert.equal(requests.length, 2);
  requests[1].resolve(page(['b', 'c'], 'c2'));
  await settle();
  assert.deepEqual(snapshot().items.map((item) => item._id), ['a', 'b', 'c']);
  assert.deepEqual(snapshot().availableTags, ['one']);
  list.loadMore();
  assert.equal(requests[2].cursor, 'c2');
  requests[2].resolve(page(['d'], 'c3'));
  await settle();
  list.loadMore();
  assert.equal(requests.length, 3);
  tick(1000);
  list.loadMore();
  assert.equal(requests[3].cursor, 'c3');
  requests[3].resolve(page(['e']));
  await settle();
  assert.equal(snapshot().hasMore, false);
  list.loadMore();
  assert.equal(requests.length, 4);
});

test('first page errors can retry and success with no matches is not an error', async () => {
  const { list, requests, snapshot } = fixture();
  list.start();
  requests[0].reject({ response: { status: 429, headers: { 'retry-after': '20' } } });
  await settle();
  assert.match(snapshot().error, /20 seconds/);
  assert.equal(snapshot().loading, false);
  list.retry();
  assert.equal(snapshot().loading, true);
  requests[1].resolve(page([]));
  await settle();
  assert.equal(snapshot().error, null);
  assert.deepEqual(snapshot().items, []);
});

test('load-more errors preserve items/cursor and retry only failed page', async () => {
  const { list, requests, snapshot, tick } = fixture();
  list.start();
  requests[0].resolve(page(['a'], 'c1'));
  await settle();
  list.loadMore();
  requests[1].reject(new Error('network'));
  await settle();
  assert.match(snapshot().moreError, /Could not load/);
  assert.deepEqual(snapshot().items, [{ _id: 'a' }]);
  assert.equal(snapshot().nextCursor, 'c1');
  tick(1000);
  list.loadMore();
  assert.equal(requests[2].cursor, 'c1');
  requests[2].resolve(page(['b']));
  await settle();
  assert.equal(snapshot().moreError, null);
  assert.deepEqual(snapshot().items.map((item) => item._id), ['a', 'b']);
});

test('refresh after mutation re-fetches first page with current filters and cancels old pages', async () => {
  const { list, requests, tick, snapshot } = fixture();
  list.start();
  list.setSearch('today');
  tick(500);
  requests[1].resolve(page(['a'], 'c1', ['tag']));
  await settle();
  list.loadMore();
  list.refresh();
  assert.equal(requests[2].signal.aborted, true);
  assert.equal(requests[3].cursor, null);
  assert.equal(requests[3].search, 'today');
  requests[3].resolve(page(['new']));
  requests[2].resolve(page(['obsolete']));
  await settle();
  assert.deepEqual(snapshot().items, [{ _id: 'new' }]);
});

test('stop cancels timers/requests and ignores completions after navigation', async () => {
  const { list, requests, tick, snapshot } = fixture();
  list.start();
  list.setSearch('abc');
  list.stop();
  tick(1000);
  assert.equal(requests.length, 1);
  requests[0].resolve(page(['old']));
  await settle();
  assert.deepEqual(snapshot().items, []);
  list.start();
  assert.equal(requests.length, 2);
  list.stop();
  assert.equal(requests[1].signal.aborted, true);
  requests[1].resolve(page(['old2']));
  await settle();
  assert.deepEqual(snapshot().items, []);
});

test('a repeated server cursor cannot append the same page forever', async () => {
  const { list, requests, snapshot } = fixture();
  list.start();
  requests[0].resolve(page(['first'], 'c1'));
  await settle();
  list.loadMore();
  requests[1].resolve(page(['same'], 'c1'));
  await settle();
  assert.match(snapshot().moreError, /Could not load/);
  assert.deepEqual(snapshot().items, [{ _id: 'first' }]);
});

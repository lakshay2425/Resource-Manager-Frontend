// Optional: run against a locally started Vite preview with VITE_BACKEND_URL
// set to http://localhost:3000/api. Requires Playwright and a Chromium browser.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const app = process.env.TEST_APP_URL ?? 'http://127.0.0.1:5187';
const api = 'http://localhost:3000';
const owner = { id: 'test-user', email: 'fixture@example.test', name: 'Fixture User', username: 'fixture', plan: 'paid' };
let items = Array.from({ length: 25 }, (_, i) => ({
  _id: `res-${i + 1}`,
  name: `Resource number ${i + 1}`,
  description: i === 24 ? 'Find me after page one' : 'Helpful resource',
  tags: i === 24 ? ['rare tag'] : [i % 2 ? 'javascript' : 'postgres'],
  status: i % 2 ? 'private' : 'public',
  email: owner.email,
  sourceLink: 'https://example.test/resource',
  createdAt: '2026-12-29T00:00:00.000Z',
  owner,
}));
let bookmarks = items.map((resource, i) => ({ _id: `bookmark-${i + 1}`, resourceId: { ...resource } }));
const collections = Array.from({ length: 25 }, (_, i) => ({
  id: `collection-${i + 1}`, name: `Collection ${i + 1}`,
  slug: `collection-${i + 1}`, description: i === 24 ? 'Special description' : 'Curated links',
  visibility: 'public', item_count: 0, owner, created_at: '2026-12-29T00:00:00.000Z', order_index: i,
}));
const requests = [];
let failMore = true;
let failSearch = true;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  headless: true,
  args: ['--no-sandbox'],
});
try {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === new URL(app).origin) return route.continue();
    if (url.origin !== api) return route.abort();
    const headers = {
      'access-control-allow-origin': new URL(app).origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS',
    };
    const json = (value, status = 200, extraHeaders = {}) => route.fulfill({
      status, headers: { ...headers, ...extraHeaders }, json: value,
    });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname === '/api/auth/session') return json({ authenticated: true, user: owner });
    if (url.pathname === '/api/auth/logout') return json({});
    if (url.pathname === '/api/bookmarks/ids') return json({ bookMarkedResouces: bookmarks.map((b) => ({ _id: b._id, resourceId: b.resourceId._id })) });
    if (request.method() === 'DELETE' && url.pathname.startsWith('/api/bookmarks/')) {
      bookmarks = bookmarks.filter((b) => b._id !== url.pathname.split('/').pop());
      return json({ message: 'removed' });
    }
    if (request.method() === 'DELETE' && url.pathname.startsWith('/api/resources/')) {
      items = items.filter((i) => i._id !== url.pathname.split('/').pop());
      return json({ message: 'removed' });
    }
    if (url.pathname === '/api/collections') return json({ collections: [collections[0]] });
    if (url.pathname === '/api/collections/collection-1' || url.pathname === '/api/collections/u/fixture/collection-1') {
      return json({ collection: { ...collections[0], item_statuses: [], items: [] } });
    }
    const base = url.pathname === '/api/resources' ? items :
      url.pathname === '/api/resources/publicResources' ? items.filter((i) => i.status === 'public') :
      url.pathname === '/api/collections/public' ? collections :
      url.pathname === '/api/bookmarks' ? bookmarks : null;
    if (!base) return json({}, 404);
    const field = url.pathname === '/api/collections/public' ? 'collections' :
      url.pathname === '/api/bookmarks' ? 'bookMarkedResouces' : 'data';
    const query = url.searchParams.get('search') ?? '';
    const status = url.searchParams.get('status');
    const tags = url.searchParams.getAll('tags');
    const cursor = url.searchParams.get('cursor');
    requests.push({ path: url.pathname, query, status, tags, cursor });
    if (cursor && url.pathname === '/api/resources' && failMore) {
      failMore = false;
      return json({ message: 'Temporary failure' }, 500);
    }
    if (query === 'retry me' && failSearch) {
      failSearch = false;
      return json({ message: 'Too many requests' }, 429, { 'retry-after': '1', 'access-control-expose-headers': 'retry-after' });
    }
    // Delay actual results to exercise skeletons and cancellation.
    await delay(query === 'old search' ? 900 : 200);
    const resourceOf = (value) => value.resourceId ?? value;
    const selected = base.filter((value) => {
      const item = resourceOf(value);
      return (!status || item.status === status) &&
        (!query || `${item.name} ${item.description}`.toLowerCase().includes(query.toLowerCase())) &&
        (!tags.length || tags.some((tag) => item.tags.includes(tag)));
    });
    const offset = cursor ? Number(cursor.replace('fixture-', '')) : 0;
    const end = offset + 20;
    const hasMore = selected.length > end;
    const response = { [field]: selected.slice(offset, end), hasMore, nextCursor: hasMore ? `fixture-${end}` : null };
    if (!cursor && field !== 'collections') response.availableTags = [...new Set(base.flatMap((value) => resourceOf(value).tags ?? []))];
    return json(response).catch(() => {}); // aborted requests no longer have a browser consumer
  });

  const navigate = async (path, heading) => {
    await page.goto(app + path);
    await page.getByRole('heading', { name: heading, exact: true }).waitFor();
  };
  const search = () => page.getByRole('searchbox', { name: 'Search names and descriptions' });
  const results = (entity) => page.getByRole('region', { name: `${entity} results` });
  const verifyNoHorizontalOverflow = async () => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'mobile viewport has horizontal overflow');
  };

  await navigate('/resources', 'My Resources');
  await results('resources').getByText('Showing 20 resources so far').waitFor();
  assert.equal(await results('resources').locator('article').count(), 20);
  await verifyNoHorizontalOverflow();
  // Failed append retains 20 items and allows retry of exactly the same cursor.
  await page.getByRole('button', { name: 'Load more', exact: true }).click();
  await page.getByRole('button', { name: 'Retry loading more' }).waitFor();
  assert.equal(await results('resources').locator('article').count(), 20);
  await page.getByRole('button', { name: 'Retry loading more' }).click();
  await results('resources').getByText('Showing 25 resources', { exact: true }).waitFor();
  assert.equal(await results('resources').locator('article').count(), 25);
  assert.equal(requests.filter((r) => r.path === '/api/resources' && r.cursor === 'fixture-20').length, 2);

  await search().fill('old search');
  await delay(600);
  await search().fill('Find me after');
  await results('resources').getByText('Resource number 25', { exact: true }).waitFor();
  await delay(1000);
  assert.equal(await results('resources').locator('article').count(), 1);
  assert.equal(await results('resources').getByText('Resource number 25', { exact: true }).count(), 1);
  await search().fill('rare tag');
  await results('resources').getByRole('heading', { name: 'No matching resources found' }).waitFor();
  await page.getByRole('button', { name: /clear filters/i }).first().click();
  await results('resources').getByText('Showing 20 resources so far').waitFor();
  await page.locator('summary').click();
  await page.getByLabel('rare tag', { exact: true }).check();
  await page.getByLabel('postgres', { exact: true }).check();
  await page.getByRole('button', { name: 'Public', exact: true }).click();
  await results('resources').getByText('Resource number 25', { exact: true }).waitFor();
  assert.deepEqual(requests.filter((r) => r.path === '/api/resources').at(-1).tags.sort(), ['postgres', 'rare tag']);
  assert.equal(requests.filter((r) => r.path === '/api/resources').at(-1).status, 'public');
  await search().fill('retry me');
  await results('resources').getByRole('heading', { name: 'Unable to load resources' }).waitFor();
  assert(await search().isVisible());
  await results('resources').getByRole('button', { name: 'Try again' }).click();
  await results('resources').getByRole('heading', { name: 'No matching resources found' }).waitFor();
  await page.getByRole('button', { name: /clear filters/i }).first().click();
  await results('resources').getByText('Showing 20 resources so far').waitFor();
  await results('resources').locator('article').filter({ has: page.getByText('Resource number 1', { exact: true }) }).getByTitle('Delete Resource').click();
  await page.getByRole('button', { name: 'Delete Resource', exact: true }).filter({ hasText: 'Delete Resource' }).click();
  await page.waitForFunction(() => ![...document.querySelectorAll('section[aria-label="resources results"] article h3')].some((h) => h.textContent === 'Resource number 1'));
  await results('resources').getByText('Showing 20 resources so far').waitFor();

  await navigate('/public-resources', 'Community Resources');
  await results('resources').getByText('Resource number 25', { exact: true }).waitFor();
  await search().fill('Find me after');
  await results('resources').getByText('Showing 1 resource', { exact: true }).waitFor();
  assert.equal(requests.filter((r) => r.path === '/api/resources/publicResources').at(-1).status, null);

  await navigate('/collections/public', 'Public Collections');
  await results('collections').getByText('Showing 20 collections so far').waitFor();
  await page.getByRole('button', { name: 'Load more', exact: true }).click();
  await results('collections').getByText('Showing 25 collections', { exact: true }).waitFor();
  await search().fill('Special description');
  await results('collections').getByText('Collection 25', { exact: true }).waitFor();
  assert.equal(await results('collections').locator('article').count(), 1);
  assert.equal(await page.locator('summary').count(), 0);

  await navigate('/bookmarks', 'My Bookmarks');
  await results('bookmarks').getByText('Showing 20 bookmarks so far').waitFor();
  await page.getByRole('button', { name: 'Private', exact: true }).click();
  await results('bookmarks').getByText('Showing 12 bookmarks', { exact: true }).waitFor();
  await search().fill('Resource number 2');
  await results('bookmarks').getByText('Resource number 2', { exact: true }).waitFor();
  const beforeRemoval = requests.filter((r) => r.path === '/api/bookmarks').length;
  await results('bookmarks').locator('article').filter({ hasText: 'Resource number 2' }).first().getByTitle('Remove from bookmarks').click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.waitForFunction(() => ![...document.querySelectorAll('section[aria-label="bookmarks results"] article h3')].some((h) => h.textContent === 'Resource number 2'));
  assert(requests.filter((r) => r.path === '/api/bookmarks').length > beforeRemoval);

  await navigate('/collections/id/collection-1', 'Collection 1');
  await page.getByRole('button', { name: /add resource/i }).click();
  const picker = page.getByPlaceholder('Search your resources...');
  await picker.fill('Find me after');
  await page.getByRole('option', { name: 'Resource number 25' }).waitFor({ state: 'attached' });
  assert.equal(await page.getByRole('option', { name: 'Resource number 25' }).count(), 1);
  await verifyNoHorizontalOverflow();

  assert.deepEqual(pageErrors, [], 'Uncaught browser errors');
  console.log('PASS: actual Chromium mobile UI, four route lists, picker, pending/error/empty states, filters, pagination, mutation refresh and stale search safety.');
} finally {
  await browser.close();
}

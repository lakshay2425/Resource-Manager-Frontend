// Optional integration: npm run build with VITE_BACKEND_URL=http://127.0.0.1:4181/api,
// then CHROMIUM_PATH=... PLAYWRIGHT_MODULE=... node tests/browser-shared-drafts.mjs.
// Uses the actual production service worker, IndexedDB and UI, but a synthetic
// local API; does not contact Google or any real service.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');

const appPort = 4180;
const apiPort = 4181;
const app = 'http://127.0.0.1:' + appPort;
const api = 'http://127.0.0.1:' + apiPort;
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png',
  '.txt': 'text/plain', '.xml': 'application/xml', '.svg': 'image/svg+xml',
};
let leakedShareRequests = 0;
const staticServer = createServer(async (req, res) => {
  const pathname = new URL(req.url, app).pathname;
  if (req.method === 'POST') {
    if (pathname === '/share/receive') leakedShareRequests++;
    res.writeHead(405).end();
    return;
  }
  let file = resolve('dist', '.' + pathname);
  if (!extname(file)) file = resolve('dist/index.html');
  try {
    const content = await readFile(file);
    res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream' }).end(content);
  } catch { res.writeHead(404).end(); }
});
const alice = { id: 'fixture-alice', email: 'alice@example.test', name: 'Alice', username: 'alice', plan: 'free' };
const bob = { id: 'fixture-bob', email: 'bob@example.test', name: 'Bob', username: 'bob', plan: 'free' };
let owner = null;
const posts = [];
const receipts = new Map();
const storedResources = [];
let lostResponse = false;
let denyRetry = false;
let delayResponse = false;
const readBody = async (req) => {
  let text = '';
  for await (const chunk of req) text += chunk;
  return text ? JSON.parse(text) : {};
};
const apiServer = createServer(async (req, res) => {
  const url = new URL(req.url, api);
  const headers = {
    'access-control-allow-origin': app,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type,idempotency-key',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'content-type': 'application/json',
    'cache-control': 'no-store',
  };
  const send = (status, data) => res.writeHead(status, headers).end(JSON.stringify(data));
  if (req.method === 'OPTIONS') return send(204, {});
  if (url.pathname === '/api/auth/session') return send(200, owner ? { authenticated: true, user: owner } : { authenticated: false });
  if (url.pathname === '/api/auth/logout') return send(200, {});
  if (url.pathname !== '/api/resources/shared-drafts' || req.method !== 'POST') return send(404, {});
  const body = await readBody(req);
  const key = req.headers['idempotency-key'];
  posts.push({ ...body, key });
  if (!owner) return send(401, { message: 'Sign in' });
  if (owner.id !== body.expectedUserId) return send(409, { code: 'ACCOUNT_CHANGED' });
  if (denyRetry) { denyRetry = false; return send(429, { message: 'Too many requests' }); }
  const receiptKey = owner.id + key;
  if (receipts.has(receiptKey)) return send(200, { id: receipts.get(receiptKey), replayed: true });
  if (body.name === 'Duplicate fixture') return send(409, {
    code: 'RESOURCE_DUPLICATE', conflictingResource: { id: 'existing', name: body.name, sourceLink: body.link, status: 'private' },
  });
  const id = randomUUID();
  receipts.set(receiptKey, id);
  storedResources.push({ id, ...body, key });
  if (delayResponse) {
    delayResponse = false;
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
  if (lostResponse) { lostResponse = false; return send(500, { message: 'Unknown result' }); }
  return send(201, { id, replayed: false });
});
const listen = (server, port) => new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
await Promise.all([listen(staticServer, appPort), listen(apiServer, apiPort)]);

const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
  // Keep every real provider outside this synthetic browser fixture.
  await context.route('**/*', (route) => {
    const origin = new URL(route.request().url()).origin;
    return [app, api].includes(origin) ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => dialog.accept());
  const list = () => page.locator('main article');
  const heading = () => page.getByRole('heading', { name: 'Shared drafts', exact: true });
  const waitEmpty = () => page.getByText('No shared drafts', { exact: true }).waitFor();
  const nav = async () => {
    await page.goto(app + '/share/drafts');
    await heading().waitFor();
  };
  const waitValue = async (name, count) => {
    await page.waitForFunction(({ name, count }) => {
      const inputs = [...document.querySelectorAll('main article input[type=text]')];
      return inputs.filter((input) => input.value === name).length === count;
    }, { name, count });
  };
  const draftCard = (name, target = page) => target.locator('main article').filter({
    has: target.locator('input[type="text"][value=' + JSON.stringify(name) + ']'),
  });
  const readDrafts = (target = page) => target.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('resourcehub-shared-drafts', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const read = db.transaction('drafts', 'readonly').objectStore('drafts').getAll();
      read.onsuccess = () => { db.close(); resolve(read.result); };
      read.onerror = () => { db.close(); reject(read.error); };
    };
  }));
  const share = async (fields) => {
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
      page.evaluate((values) => {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = '/share/receive';
        for (const [name, value] of Object.entries(values)) {
          const input = document.createElement('input');
          input.type = 'hidden'; input.name = name; input.value = value; form.append(input);
        }
        document.body.append(form); form.submit();
      }, fields),
    ]);
    await heading().waitFor();
    await page.waitForFunction(() => location.pathname === '/share/drafts' && !location.search);
    assert.equal(leakedShareRequests, 0, 'the share POST must be intercepted locally by the worker');
  };

  await nav();
  await waitEmpty();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await share({ title: 'Guest example', url: 'https://example.test/guest?a=1' });
  await waitValue('Guest example', 1);
  assert.equal(await list().count(), 1);
  assert.equal(posts.length, 0);
  assert.equal((await readDrafts())[0].ownerId, null);
  assert(await page.getByText('Guest draft • on this device').isVisible());
  assert(await page.getByRole('button', { name: 'Create resource', exact: true }).count() === 0);
  await draftCard('Guest example').getByLabel('Resource Name').fill('Edited while logged out');
  await draftCard('Edited while logged out').getByRole('button', {name: 'Save draft', exact: true}).click();
  await page.getByText('Changes saved on this device.', {exact: true}).waitFor();
  await page.reload();
  await waitValue('Edited while logged out', 1);
  assert.equal(posts.length, 0);

  // Simulate the fresh, verified session response after login; it must not
  // automatically claim or upload an older guest draft.
  owner = alice;
  await page.reload();
  await draftCard('Edited while logged out').getByRole('button', {name: 'Keep for my account'}).waitFor();
  assert.equal((await readDrafts())[0].ownerId, null);
  await draftCard('Edited while logged out').getByRole('button', {name: 'Keep for my account'}).click();
  await page.getByText('Draft kept for your account.', {exact: false}).waitFor();
  assert.equal((await readDrafts())[0].ownerId, alice.id);
  assert.equal(posts.length, 0);

  await share({ title: 'Duplicate fixture', text: 'https://example.test/duplicate Read this article' });
  await waitValue('Duplicate fixture', 1);
  assert.equal((await readDrafts()).find(d => d.name === 'Duplicate fixture').ownerId, alice.id);
  assert.equal(posts.length, 0);
  await draftCard('Duplicate fixture').getByRole('button', {name: 'Create resource', exact: true}).click();
  await draftCard('Duplicate fixture').getByRole('heading', {name: 'Review the conflict'}).waitFor();
  assert.equal(posts.length, 1);
  const firstKey = posts.at(-1).key;
  await draftCard('Duplicate fixture').getByLabel('Resource Name').fill('Resolved duplicate');
  await draftCard('Resolved duplicate').getByRole('button', {name:'Create resource', exact:true}).click();
  await waitValue('Resolved duplicate', 0);
  assert.equal(posts.length, 2);
  assert.notEqual(posts.at(-1).key, firstKey);
  assert.equal(storedResources.length, 1);

  await share({title:'Duplicate fixture', url:'https://example.test/duplicate'});
  await draftCard('Duplicate fixture').getByRole('button', {name:'Create resource', exact:true}).click();
  await draftCard('Duplicate fixture').getByRole('heading', {name:'Review the conflict'}).waitFor();
  await draftCard('Duplicate fixture').getByRole('button', {name:'Use existing resource'}).click();
  await waitValue('Duplicate fixture', 0);
  assert.equal(storedResources.length, 1);

  // Server commit followed by a lost response; later retry can be rate-limited
  // but uncertainty and exact key/payload must survive.
  await share({title:'Lost response fixture', url:'https://example.test/retry'});
  lostResponse = true;
  await draftCard('Lost response fixture').getByRole('button', {name:'Create resource', exact:true}).click();
  await draftCard('Lost response fixture').getByRole('button', {name:'Retry unchanged draft'}).waitFor();
  const lostKey = posts.at(-1).key;
  assert.equal(await draftCard('Lost response fixture').getByLabel('Resource Name').isDisabled(), true);
  denyRetry = true;
  await draftCard('Lost response fixture').getByRole('button', {name:'Retry unchanged draft'}).click();
  await page.getByText('The earlier save is still unconfirmed', {exact:false}).waitFor();
  assert.equal((await readDrafts()).find(d=>d.name==='Lost response fixture').key, lostKey);
  await page.reload();
  await draftCard('Lost response fixture').getByRole('button', {name:'Retry unchanged draft'}).click();
  await waitValue('Lost response fixture', 0);
  assert.equal(posts.at(-1).key, lostKey);
  assert.equal(storedResources.filter(r=>r.name==='Lost response fixture').length, 1);

  // A stale UI session cannot save a draft to a different account, and a
  // second tab's sign-in change hides account-owned drafts.
  owner = bob;
  await draftCard('Edited while logged out').getByRole('button',{name:'Create resource',exact:true}).click();
  await page.getByText('The signed-in account changed.', {exact:false}).waitFor();
  assert.equal(storedResources.some(r=>r.name==='Edited while logged out'),false);
  const other = await context.newPage();
  await other.goto(app + '/share/drafts');
  await other.getByRole('heading',{name:'Shared drafts',exact:true}).waitFor();
  await other.getByText('No shared drafts',{exact:true}).waitFor();
  await waitEmpty();
  assert.equal((await readDrafts()).filter(d=>d.ownerId===alice.id).length,1);
  await other.close();

  // Installed app has a precached shell; actual offline POST must still
  // capture the URL without reaching the static/API server.
  await context.setOffline(true);
  await share({title:'Offline capture', text:'Saved from app https://example.test/offline'});
  await waitValue('Offline capture',1);
  const offlineDraft = (await readDrafts()).find(d=>d.name==='Offline capture');
  assert.equal(offlineDraft.ownerId,null);
  assert(await page.getByText('You are offline. You can save draft changes locally', {exact:false}).isVisible());
  assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('https://example.test/offline')),false);
  await context.setOffline(false);
  await page.reload();
  await draftCard('Offline capture').getByRole('button',{name:'Claim and create resource'}).click();
  await waitValue('Offline capture',0);
  assert.equal(storedResources.find(r=>r.name==='Offline capture').expectedUserId,bob.id);

  // Invalid shares are rejected without creating drafts.
  const countBefore = (await readDrafts()).length;
  await share({title:'Bad share',url:'https://user:pass@example.test'});
  await page.getByText('No valid HTTP or HTTPS link was received.', {exact:false}).waitFor();
  assert.equal((await readDrafts()).length,countBefore);

  // Recover an expired syncing state and preserve the original key.
  await share({title:'Interrupted sync',url:'https://example.test/interrupted'});
  await waitValue('Interrupted sync',1);
  const interrupted = (await readDrafts()).find(d=>d.name==='Interrupted sync');
  await page.evaluate(id=>new Promise((resolve,reject)=>{
    const r=indexedDB.open('resourcehub-shared-drafts',1);
    r.onsuccess=()=>{
      const db=r.result,tx=db.transaction('drafts','readwrite'),store=tx.objectStore('drafts'),get=store.get(id);
      get.onsuccess=()=>store.put({...get.result,status:'syncing',leaseId:'interrupted',leaseUntil:0,revision:get.result.revision+1});
      tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);
    };
  }),interrupted.id);
  await page.reload();
  await draftCard('Interrupted sync').getByRole('button',{name:'Retry unchanged draft'}).waitFor();
  assert.equal((await readDrafts()).find(d=>d.id===interrupted.id).key,interrupted.key);
  assert.equal(await draftCard('Interrupted sync').getByLabel('Resource Name').isDisabled(), true);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));

  // Both tabs are allowed to view the same owned draft, but only one may
  // acquire the IndexedDB lease for submission.
  const parallel = await context.newPage();
  await parallel.goto(app + '/share/drafts');
  await draftCard('Interrupted sync',parallel).getByRole('button',{name:'Retry unchanged draft'}).waitFor();
  const prior = posts.length;
  delayResponse=true;
  await Promise.allSettled([
    draftCard('Interrupted sync').getByRole('button',{name:'Retry unchanged draft'}).click({timeout:2500}),
    draftCard('Interrupted sync',parallel).getByRole('button',{name:'Retry unchanged draft'}).click({timeout:2500}),
  ]);
  await waitValue('Interrupted sync',0);
  assert.equal(posts.length,prior+1);
  await parallel.close();

  await page.setViewportSize({width:1280,height:800});
  await nav();
  await waitEmpty();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log('PASS: built PWA share POST interception, IndexedDB offline capture, guest claim, review-before-submit, account isolation, conflicts, replay, lease recovery and cross-tab guard.');
} finally {
  await browser.close();
  staticServer.close();
  apiServer.close();
}

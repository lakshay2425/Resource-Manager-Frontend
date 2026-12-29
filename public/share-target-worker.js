// Imported by the Workbox-generated worker. Keep the database/store/version in
// sync with src/utilis/sharedDraftStore.js. This handles only the OS share POST.
(() => {
  const database = 'resourcehub-shared-drafts';
  const storeName = 'drafts';
  const destination = '/share/drafts';

  function validLink(value) {
    const link = String(value || '').trim();
    if (!link || /\s/.test(link) || new TextEncoder().encode(link).length > 2048) return null;
    try {
      const url = new URL(link);
      return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
        ? link
        : null;
    } catch {
      return null;
    }
  }

  function extractShare(form) {
    const direct = typeof form.get('url') === 'string' ? form.get('url') : '';
    const text = typeof form.get('text') === 'string' ? form.get('text') : '';
    const title = typeof form.get('title') === 'string' ? form.get('title') : '';
    let link = validLink(direct) || validLink(text);
    if (!link) {
      for (const match of text.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
        link = validLink(match[0].replace(/[),.!?;]+$/, ''));
        if (link) break;
      }
    }
    return link ? { link, name: title.trim().slice(0, 100) } : null;
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = self.indexedDB.open(database, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(storeName)) {
          request.result.createObjectStore(storeName, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Storage is unavailable'));
    });
  }

  async function saveShare(fields) {
    const db = await openDatabase();
    try {
      const now = Date.now();
      const id = self.crypto.randomUUID();
      const draft = {
        id, key: self.crypto.randomUUID(), ownerId: null, capturePending: true,
        ...fields, status: 'pending', uncertain: false, revision: 0,
        createdAt: now, updatedAt: now,
      };
      await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || new Error('Storage failed'));
        tx.onerror = () => reject(tx.error || new Error('Storage failed'));
        tx.objectStore(storeName).add(draft);
      });
      return id;
    } finally {
      db.close();
    }
  }

  function redirect(query) {
    return Response.redirect(new URL(destination + query, self.location.origin).href, 303);
  }

  async function receive(request) {
    // Reject cross-site form submissions; system-initiated navigation has no
    // external web initiator. Never echo incoming content to URLs/logs.
    if (request.mode !== 'navigate' || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
      return redirect('?shareError=invalid');
    }
    let fields;
    try {
      fields = extractShare(await request.formData());
    } catch {
      return redirect('?shareError=invalid');
    }
    if (!fields) return redirect('?shareError=invalid');
    try {
      const id = await saveShare(fields);
      return redirect('?incoming=' + encodeURIComponent(id));
    } catch {
      return redirect('?shareError=storage');
    }
  }

  self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    if (event.request.method === 'POST' && url.origin === self.location.origin &&
        url.pathname === '/share/receive') {
      event.respondWith(receive(event.request));
    }
  });
})();

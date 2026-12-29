import {
  activeLease, canSeeDraft, normalizedDraftFields, recoverDraft,
  SYNC_LEASE_MS, validateDraft,
} from './sharedDraftRules.js';

// Also used by public/share-target-worker.js. No draft data is stored in
// localStorage or sent to a server before explicit user submission.
const DB_NAME = 'resourcehub-shared-drafts';
const STORE = 'drafts';
const EVENT = 'resourcehub-shared-draft-change';
const channel = typeof BroadcastChannel === 'function'
  ? new BroadcastChannel(EVENT)
  : null;

const notify = () => {
  channel?.postMessage('changed');
  window.dispatchEvent(new Event(EVENT));
};

export function subscribeDrafts(listener) {
  window.addEventListener(EVENT, listener);
  channel?.addEventListener('message', listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    channel?.removeEventListener('message', listener);
  };
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Storage is unavailable'));
    request.onsuccess = () => resolve(request.result);
  });
}

async function transact(mode, run) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let result;
      let failure;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure || tx.error || new Error('Storage failed'));
      tx.onerror = () => reject(tx.error || new Error('Storage failed'));
      const finish = (value) => { result = value; };
      const fail = (error) => {
        failure = error;
        tx.abort();
      };
      try {
        run(tx.objectStore(STORE), finish, fail);
      } catch (error) {
        fail(error);
      }
    });
  } finally {
    db.close();
  }
}

export async function listDrafts(userId, now = Date.now()) {
  const records = await transact('readwrite', (store, finish) => {
    const request = store.getAll();
    request.onsuccess = () => {
      const drafts = request.result.filter((draft) => {
        // A fresh OS handoff is finalized by its receiving page only. An
        // interrupted handoff becomes a recoverable guest draft after a minute.
        return canSeeDraft(draft, userId) &&
          (!draft.capturePending || now - draft.createdAt >= SYNC_LEASE_MS);
      }).map((draft) => {
        let current = recoverDraft(draft, now);
        if (current.capturePending) {
          current = { ...current, capturePending: false, revision: current.revision + 1 };
        }
        if (current !== draft) store.put(current);
        return current;
      });
      finish(drafts.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id)));
    };
  });
  return records;
}

async function mutate(id, transform) {
  const result = await transact('readwrite', (store, finish, fail) => {
    const request = store.get(id);
    request.onsuccess = () => {
      try {
        const draft = request.result;
        if (!draft) throw new Error('This draft is no longer available.');
        const replacement = transform(draft);
        if (replacement === null) store.delete(id);
        else if (replacement !== draft) store.put(replacement);
        finish(replacement);
      } catch (error) {
        fail(error);
      }
    };
  });
  notify();
  return result;
}

const revise = (draft, changes) => ({
  ...draft, ...changes, revision: draft.revision + 1, updatedAt: Date.now(),
});

function assertEditable(draft, userId, revision) {
  if (!canSeeDraft(draft, userId) || draft.capturePending) {
    throw new Error('This draft belongs to a different account or is being received.');
  }
  if (draft.revision !== revision) throw new Error('This draft changed in another tab. Review it again.');
  if (activeLease(draft)) throw new Error('This draft is already being submitted.');
  return recoverDraft(draft);
}

// The first receiving page waits for its actual verified session. If no
// session (logged out/offline), ownership stays null; a later login cannot
// silently claim it. Never reassign a draft already finalized in another tab.
export function finishCapture(id, verifiedUserId) {
  return mutate(id, (draft) => {
    if (!draft.capturePending) return draft;
    return revise(draft, { ownerId: verifiedUserId || null, capturePending: false });
  });
}

function applyFields(draft, fields) {
  const normalized = normalizedDraftFields(fields);
  const changed = draft.name !== normalized.name || draft.link !== normalized.link;
  if (!changed) return draft;
  if (draft.uncertain) throw new Error('Retry the previous request unchanged before editing this draft.');
  return revise(draft, {
    ...normalized, key: crypto.randomUUID(), status: 'pending', error: null,
    conflict: null, uncertain: false, leaseId: null, leaseUntil: null,
  });
}

export function saveDraft(id, userId, revision, fields, { claim = false } = {}) {
  const error = validateDraft(fields, { complete: false });
  if (error) return Promise.reject(new Error(error));
  return mutate(id, (record) => {
    let draft = assertEditable(record, userId, revision);
    if (claim) {
      if (!userId || draft.ownerId !== null) throw new Error('Sign in to claim this guest draft.');
      draft = revise(draft, { ownerId: userId });
    }
    return applyFields(draft, fields);
  });
}

export function beginSync(id, userId, revision, fields) {
  const error = validateDraft(fields);
  if (!userId || error) return Promise.reject(new Error(error || 'Sign in to create this resource.'));
  return mutate(id, (record) => {
    let draft = assertEditable(record, userId, revision);
    draft = applyFields(draft, fields);
    if (draft.status === 'conflict') throw new Error('Edit the draft or resolve its conflict before submitting.');
    return revise(draft, {
      ownerId: userId, status: 'syncing', error: null, conflict: null,
      leaseId: crypto.randomUUID(), leaseUntil: Date.now() + SYNC_LEASE_MS,
    });
  });
}

export function finishSync(attempt, outcome) {
  return mutate(attempt.id, (draft) => {
    if (draft.ownerId !== attempt.ownerId || draft.key !== attempt.key ||
        draft.leaseId !== attempt.leaseId || draft.status !== 'syncing') {
      // Stale completion from another tab/expired lease cannot overwrite a
      // more recent review or request.
      return draft;
    }
    if (outcome === 'success') return null;
    return revise(draft, { ...outcome, leaseId: null, leaseUntil: null });
  });
}

export function discardDraft(id, userId, revision) {
  return mutate(id, (draft) => {
    assertEditable(draft, userId, revision);
    return null;
  });
}

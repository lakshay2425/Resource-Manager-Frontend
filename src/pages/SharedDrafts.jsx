import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Layers, Inbox, Loader2, Lock, AlertCircle } from 'lucide-react';
import { AuthContext } from '../context/AuthContext.jsx';
import { useOnlineStatus } from '../context/OnlineStatusContext.jsx';
import { usePageSeo } from '../hooks/usePageSeo.js';
import axiosInstance from '../utilis/Axios.jsx';
import {
  beginSync, discardDraft, finishCapture, finishSync, listDrafts, saveDraft, subscribeDrafts,
} from '../utilis/sharedDraftStore.js';
import {
  activeLease, classifySyncError, classifySyncResponse, normalizedDraftFields,
  SYNC_TIMEOUT_MS,
} from '../utilis/sharedDraftRules.js';

const path = '/share/drafts';
const fieldClass = 'input w-full';
const secondaryClass = 'px-3 py-2 rounded-lg border border-stone-300 text-sm font-medium hover:bg-stone-50 disabled:opacity-50 disabled:cursor-not-allowed';
const statusLabel = {
  pending: 'Pending review', syncing: 'Submitting', conflict: 'Conflict', failed: 'Needs attention',
};
const genericError = 'The local draft could not be updated. Reopen this page and try again.';

function DraftForm({ draft, userId, gmail, isOnline, onRefresh, onNotice }) {
  const [fields, setFields] = useState(() => ({ name: draft.name, link: draft.link }));
  const [revision, setRevision] = useState(draft.revision);
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const inFlight = useRef(false);
  // Refresh from the stored revision on changes, unless the current inputs
  // need review because another tab changed the draft while editing.
  const changedElsewhere = revision !== draft.revision;
  const dirty = fields.name !== draft.name || fields.link !== draft.link;
  const busy = working || activeLease(draft);
  const editDisabled = busy || draft.uncertain || changedElsewhere;
  const guest = draft.ownerId === null;
  const validActor = !!userId;
  const locked = !guest && draft.ownerId !== userId;

  const loadStored = () => {
    setFields({ name: draft.name, link: draft.link });
    setRevision(draft.revision);
    setMessage('');
  };

  const run = async (fn) => {
    if (inFlight.current || locked) return;
    inFlight.current = true;
    setWorking(true);
    setMessage('');
    try {
      await fn();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : genericError);
    } finally {
      inFlight.current = false;
      setWorking(false);
      onRefresh();
    }
  };

  const save = (claim = false) => run(async () => {
    const saved = await saveDraft(draft.id, userId, revision, fields, { claim });
    setFields({ name: saved.name, link: saved.link });
    setRevision(saved.revision);
    onNotice(claim ? 'Draft kept for your account. It has not been uploaded.' : 'Changes saved on this device.');
  });

  const submit = (event) => {
    event.preventDefault();
    if (!isOnline || !validActor || busy || changedElsewhere || locked) return;
    return run(async () => {
      // An explicit submit claims a guest draft for the currently displayed
      // account and atomically reserves a key. The API rechecks expectedUserId.
      const attempt = await beginSync(draft.id, userId, revision, fields);
      setRevision(attempt.revision);
      setFields({ name: attempt.name, link: attempt.link });
      let outcome;
      try {
        const response = await axiosInstance.post('/resources/shared-drafts', {
          ...normalizedDraftFields(attempt),
          expectedUserId: attempt.ownerId,
        }, {
          headers: { 'Idempotency-Key': attempt.key },
          timeout: SYNC_TIMEOUT_MS,
        });
        outcome = classifySyncResponse(response) ? 'success' : classifySyncError(null);
      } catch (error) {
        outcome = classifySyncError(error);
      }
      if (attempt.uncertain && outcome !== 'success' && outcome.status !== 'conflict') {
        outcome = {
          ...outcome, uncertain: true,
          error: outcome.error + ' The earlier save is still unconfirmed; retry without changing the draft.',
        };
      }
      const updated = await finishSync(attempt, outcome);
      if (updated) {
        setRevision(updated.revision);
        setFields({ name: updated.name, link: updated.link });
      }
      if (outcome === 'success' && !updated) {
        onNotice('Resource saved successfully. The local draft was removed.');
      }
    });
  };

  const discard = (useExisting = false) => {
    const question = useExisting
      ? 'Keep the existing resource and remove only this local draft?'
      : draft.uncertain
        ? 'This draft may already have been saved on the server. Discard only the local draft and stop retrying?'
        : 'Discard this local draft? No server resource will be changed.';
    if (!window.confirm(question)) return;
    run(async () => {
      await discardDraft(draft.id, userId, revision);
      onNotice(useExisting ? 'Using the existing resource. Local draft removed.' : 'Local draft discarded.');
    });
  };

  return (
    <article className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6 shadow-sm space-y-4 min-w-0">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <span className={'px-2.5 py-1 rounded-full text-xs font-medium ' +
          (draft.status === 'conflict' || draft.status === 'failed'
            ? 'bg-amber-100 text-amber-900' : 'bg-stone-100 text-stone-700')}>
          {statusLabel[draft.status] || statusLabel.pending}
        </span>
        <span className="text-xs text-stone-500">{guest ? 'Guest draft • on this device' : 'Your account • on this device'}</span>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-medium text-stone-700">
          Resource Name
          <input
            type="text"
            maxLength={100}
            className={fieldClass + ' mt-2'}
            value={fields.name}
            disabled={editDisabled}
            onChange={(event) => setFields({ ...fields, name: event.target.value })}
            placeholder="Give your resource a descriptive name"
          />
          <span className="block text-xs font-normal text-stone-500 mt-1">At least 5 characters before submitting.</span>
        </label>
        <label className="block text-sm font-medium text-stone-700">
          Resource Link
          <input
            type="url"
            className={fieldClass + ' mt-2'}
            value={fields.link}
            disabled={editDisabled}
            onChange={(event) => setFields({ ...fields, link: event.target.value })}
            placeholder="https://example.com/resource"
          />
        </label>

        {changedElsewhere && (
          <div role="status" className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
            This draft changed in another tab or a request recovered. Review the current version.
            <button type="button" onClick={loadStored} className="block mt-2 underline font-medium">Load current draft</button>
          </div>
        )}

        {draft.error && (
          <div role="alert" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 break-words">
            {draft.error}
          </div>
        )}

        {draft.conflict && (
          <div className="rounded-xl border border-amber-200 p-3 sm:p-4">
            <h2 className="font-semibold text-sm text-stone-900 mb-3">Review the conflict</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg bg-stone-50 p-3 min-w-0">
                <p className="font-medium text-xs text-stone-500">Already saved ({draft.conflict.status})</p>
                <p className="text-sm font-semibold break-words mt-1">{draft.conflict.name}</p>
                <p className="text-sm text-stone-600 break-all mt-1">{draft.conflict.sourceLink}</p>
              </div>
              <div className="rounded-lg bg-stone-50 p-3 min-w-0">
                <p className="font-medium text-xs text-stone-500">Local draft</p>
                <p className="text-sm font-semibold break-words mt-1">{draft.name}</p>
                <p className="text-sm text-stone-600 break-all mt-1">{draft.link}</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-stone-600">Edit the draft above to keep different content, or remove the local draft. The existing resource will not be modified.</p>
            <button className={secondaryClass + ' mt-3'} type="button"
              disabled={busy || changedElsewhere} onClick={() => discard(true)}>Use existing resource</button>
          </div>
        )}

        {message && <p role="alert" className="text-sm text-red-700 break-words">{message}</p>}
        <div className="bg-stone-50 border border-stone-200 rounded-lg p-3 flex gap-2 text-sm text-stone-600">
          <Lock className="w-4 h-4 mt-0.5 shrink-0" />
          <span>New resources are private. Nothing is uploaded until you submit.</span>
        </div>

        {guest && validActor && <p className="text-sm text-stone-600 break-words">
          Review this guest draft before assigning it to <strong>{gmail}</strong>.
        </p>}
        {!validActor && <p className="text-sm text-stone-600">
          Save any changes on this device, then sign in to review and sync.
        </p>}
        {!isOnline && <p className="text-sm text-stone-600">You are offline. You can save draft changes locally, then submit after reconnecting.</p>}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={secondaryClass}
            disabled={editDisabled || !dirty}
            onClick={() => save()}
          >Save draft</button>
          {guest && validActor && (
            <button type="button" className={secondaryClass} disabled={editDisabled} onClick={() => save(true)}>
              Keep for my account
            </button>
          )}
          <button type="button" className={secondaryClass + ' text-red-700'}
            disabled={busy || changedElsewhere}
            onClick={() => discard()}>Discard draft</button>
        </div>
        {validActor && (
          <button type="submit"
            disabled={!isOnline || busy || locked || changedElsewhere || (draft.status === 'conflict' && !dirty)}
            className="btn-primary w-full disabled:opacity-50 disabled:cursor-not-allowed">
            {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</> :
              draft.uncertain ? 'Retry unchanged draft' :
                guest ? 'Claim and create resource' : 'Create resource'}
          </button>
        )}
      </form>
    </article>
  );
}

export default function SharedDrafts() {
  usePageSeo({
    title: 'Shared drafts | ResourceHub', path, description: 'Review shared links saved on this device.', noindex: true,
  });
  const { isAuthenticated, isLoading: authLoading, userId: sessionUserId, gmail } = useContext(AuthContext);
  const { isOnline } = useOnlineStatus();
  const navigate = useNavigate();
  const location = useLocation();
  const userId = isAuthenticated && !authLoading ? sessionUserId : null;
  const [state, setState] = useState({ userId: null, drafts: [], loaded: false });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const refreshToken = useRef(0);
  const search = location.search;

  const refresh = useCallback(async () => {
    if (authLoading) return;
    const token = ++refreshToken.current;
    try {
      const drafts = await listDrafts(userId);
      if (token === refreshToken.current) {
        setState({ userId, drafts, loaded: true });
      }
    } catch {
      if (token === refreshToken.current) setError('Local storage is unavailable. Shared drafts cannot be loaded on this device.');
    }
  }, [authLoading, userId]);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    const query = new URLSearchParams(search);
    const incoming = query.get('incoming');
    const shareError = query.get('shareError');
    const finish = async () => {
      try {
        if (incoming && /^[0-9a-f-]{36}$/i.test(incoming)) {
          const draft = await finishCapture(incoming, isOnline ? userId : null);
          if (!cancelled && draft && (draft.ownerId === null || draft.ownerId === userId)) {
            setNotice('Shared link saved on this device. Review it before creating a resource.');
          }
        }
        if (shareError && !cancelled) {
          setError(shareError === 'storage'
            ? 'The shared link could not be saved on this device. Check storage and share it again.'
            : 'No valid HTTP or HTTPS link was received. Share a webpage or copy its link into a new resource.');
        }
      } catch {
        if (!cancelled) setError('The incoming draft could not be opened. Check local storage and try again.');
      } finally {
        if (!cancelled) {
          if (incoming || shareError) navigate(path, { replace: true });
          await refresh();
        }
      }
    };
    finish();
    return () => { cancelled = true; };
  }, [authLoading, search, userId, isOnline, navigate, refresh]);

  useEffect(() => {
    const stop = subscribeDrafts(refresh);
    const interval = window.setInterval(refresh, 3000);
    window.addEventListener('focus', refresh);
    return () => {
      // The ref is a request sequence, not a DOM node. Invalidate outstanding reads.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++refreshToken.current;
      stop();
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  const showDrafts = state.loaded && !authLoading && state.userId === userId;
  const drafts = showDrafts ? state.drafts : [];

  return (
    <main className="min-h-screen bg-stone-50 px-4 py-8 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-5">
        <header className="text-center">
          <div className="rounded-xl bg-slate-700 w-12 h-12 mx-auto flex items-center justify-center mb-4 shadow-md">
            <Layers className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-stone-900 mb-2">Shared drafts</h1>
          <p className="text-sm text-stone-600">Review the links shared to ResourceHub. Drafts stay on this device until you choose to submit.</p>
        </header>
        {error && <div role="alert" className="flex gap-2 bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-900">
          <AlertCircle className="w-5 h-5 shrink-0" /><span>{error}</span>
        </div>}
        {notice && <div role="status" className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-sm text-emerald-800">{notice}</div>}
        {!showDrafts ? (
          <div role="status" className="text-center text-stone-600 py-8">Checking local drafts and sign-in…</div>
        ) : drafts.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-xl p-6 text-center">
            <Inbox className="w-9 h-9 text-stone-400 mx-auto mb-3" />
            <p className="font-semibold text-stone-900">No shared drafts</p>
            <p className="text-sm text-stone-600 mt-2">Install ResourceHub on a supported device, then use another app’s Share menu to send a link here.</p>
          </div>
        ) : drafts.map((draft) => (
          <DraftForm key={draft.id + ':' + (userId || 'guest')} draft={draft} userId={userId}
            gmail={gmail} isOnline={isOnline} onRefresh={refresh} onNotice={setNotice} />
        ))}
        {userId && <Link className="block text-center text-sm underline text-slate-700" to="/resources">View my resources</Link>}
      </div>
    </main>
  );
}

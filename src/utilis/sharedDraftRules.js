export const SYNC_LEASE_MS = 60_000;
export const SYNC_TIMEOUT_MS = 20_000;

export function normalizedDraftFields(fields) {
  return { name: String(fields.name || '').trim(), link: String(fields.link || '').trim() };
}

export function validSharedLink(link) {
  if (!link || /\s/.test(link) || new TextEncoder().encode(link).length > 2048) return false;
  try {
    const parsed = new URL(link);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function validateDraft(fields, { complete = true } = {}) {
  const { name, link } = normalizedDraftFields(fields);
  if (name.length > 100 || (complete && name.length < 5)) {
    return 'Resource name must be between 5 and 100 characters.';
  }
  if (!validSharedLink(link)) {
    return 'Enter a valid HTTP or HTTPS URL (no embedded credentials, maximum 2048 bytes).';
  }
  return '';
}

export function canSeeDraft(draft, userId) {
  return draft.ownerId === null || (!!userId && draft.ownerId === userId);
}

export function activeLease(draft, now = Date.now()) {
  return draft.status === 'syncing' && draft.leaseUntil > now;
}

export function recoverDraft(draft, now = Date.now()) {
  if (draft.status !== 'syncing' || activeLease(draft, now)) return draft;
  return {
    ...draft,
    status: 'failed',
    uncertain: true,
    leaseId: null,
    leaseUntil: null,
    error: 'The earlier request was interrupted. Retry the same draft to check whether it was saved.',
    revision: draft.revision + 1,
    updatedAt: now,
  };
}

export function classifySyncResponse(response) {
  const body = response?.data;
  const validResult = typeof body?.id === 'string' && !!body.id;
  return validResult && (
    (response.status === 201 && body.replayed === false) ||
    (response.status === 200 && body.replayed === true)
  );
}

export function classifySyncError(error) {
  const status = error?.response?.status;
  const code = error?.response?.data?.code;
  const conflict = error?.response?.data?.conflictingResource;
  if (status === 409 && code === 'RESOURCE_DUPLICATE' &&
      typeof conflict?.id === 'string' && conflict.id &&
      typeof conflict?.name === 'string' && typeof conflict?.sourceLink === 'string') {
    return {
      status: 'conflict', uncertain: false,
      error: 'A resource with this name and URL already exists in your account.',
      conflict: {
        id: conflict.id, name: conflict.name, sourceLink: conflict.sourceLink,
        status: conflict.status === 'public' ? 'public' : 'private',
      },
    };
  }
  if (status === 409 && code === 'IDEMPOTENCY_PAYLOAD_MISMATCH') {
    return {
      status: 'conflict', uncertain: false,
      error: 'The request key was already used for different content. Review the draft before editing or discarding it.',
      conflict: null,
    };
  }
  if (status === 409 && code === 'ACCOUNT_CHANGED') {
    return {
      status: 'failed', uncertain: false, conflict: null,
      error: 'The signed-in account changed. Sign back in to this draft’s account before retrying.',
    };
  }
  const knownFailures = {
    400: 'The resource could not be validated. Review the name and URL.',
    401: 'Sign in to the correct account and retry.',
    403: 'You do not have permission or have reached your resource limit.',
    404: 'The server could not save this shared draft yet. Try again later.',
    422: 'The resource could not be validated. Review the name and URL.',
    429: 'Too many requests. Wait and retry.',
  };
  if (knownFailures[status]) {
    return { status: 'failed', uncertain: false, conflict: null, error: knownFailures[status] };
  }
  // A timeout, unexpected response or server failure may follow a committed
  // insert. Keep the key and payload frozen until a confirmed replay/result.
  return {
    status: 'failed', uncertain: true, conflict: null,
    error: 'Saving could not be confirmed. Retry this same draft without changing its content.',
  };
}

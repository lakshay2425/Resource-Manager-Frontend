const PENDING_CAPTURE_KEY = 'rh_pending_resource_capture';
const PENDING_CAPTURE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const stripQueryParameters = (value) => {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    url.search = '';
    return url.toString();
  } catch {
    return null;
  }
};

const findUrl = (...values) => {
  for (const value of values) {
    const candidate = value?.match?.(/https?:\/\/[^\s<>"']+/i)?.[0] ?? value;
    const normalized = stripQueryParameters(candidate?.replace(/[),.;]+$/, '') ?? '');
    if (normalized) return normalized;
  }
  return null;
};

export const normalizeSharedResource = ({ title = '', text = '', url = '' } = {}) => {
  const link = findUrl(url, text);
  if (!link) return null;

  const plainTitle = String(title || text || '')
    .replace(/https?:\/\/[^\s<>"']+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  const parsedUrl = new URL(link);
  const name = plainTitle || `${parsedUrl.hostname.replace(/^www\./i, '')} resource`;

  return { name: name.length >= 5 ? name : `${name} link`, link };
};

export const savePendingResourceCapture = (capture) => {
  if (!capture?.link) return false;
  try {
    localStorage.setItem(PENDING_CAPTURE_KEY, JSON.stringify({ ...capture, capturedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
};

export const getPendingResourceCapture = () => {
  try {
    const capture = JSON.parse(localStorage.getItem(PENDING_CAPTURE_KEY) || 'null');
    if (!capture?.link || !capture?.name || !capture?.capturedAt) {
      clearPendingResourceCapture();
      return null;
    }
    if (Date.now() - capture.capturedAt > PENDING_CAPTURE_MAX_AGE_MS) {
      clearPendingResourceCapture();
      return null;
    }
    return capture;
  } catch {
    return null;
  }
};

export const clearPendingResourceCapture = () => {
  try {
    localStorage.removeItem(PENDING_CAPTURE_KEY);
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
};

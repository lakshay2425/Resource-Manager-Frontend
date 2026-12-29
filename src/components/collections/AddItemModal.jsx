import { useState, useEffect, useMemo, useContext } from 'react';
import { AuthContext } from '../../context/AuthContext.jsx';
import { useCursorList } from '../../hooks/useCursorList.js';
import { X, Loader2, Search, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { newItemIdempotencyKey } from '../../utilis/idempotency.js';
import { looksLikeUrl } from '../../utilis/collectionUrls.js';
import { isValidUrl } from '../../utilis/tagsFunction.js';
import { getCollectionErrorMessage } from '../../utilis/collectionErrors.js';
import { isPlanLimitError, getPlanLimitMessage } from '../../utilis/planErrors.js';
import PlanLimitBanner from '../PlanLimitBanner.jsx';
import {
  isDuplicateResourceError,
  getDuplicateResourceMessage,
} from '../../utilis/resourceErrors.js';

export default function AddItemModal({
  existingResourceIds = new Set(),
  itemStatuses = [],
  isStatusRequired = false,
  onClose,
  onAdd,
  isAdding,
  onCreateAndAdd,
  isCreatingAndAdding,
}) {
  const [view, setView] = useState('search');
  const { gmail } = useContext(AuthContext);
  const pages = useCursorList('mine', gmail);
  const search = pages.search;
  const [selectedResourceId, setSelectedResourceId] = useState('');
  const [status, setStatus] = useState(isStatusRequired ? itemStatuses[0] ?? '' : '');
  const [idempotencyKey] = useState(() => newItemIdempotencyKey());

  const [createName, setCreateName] = useState('');
  const [createUrl, setCreateUrl] = useState('');
  const [createIdempotencyKey, setCreateIdempotencyKey] = useState(() => newItemIdempotencyKey());
  const [createFieldErrors, setCreateFieldErrors] = useState({});
  const [createSubmitError, setCreateSubmitError] = useState('');
  const [planLimitError, setPlanLimitError] = useState('');

  const availableResources = useMemo(
    () => pages.items.filter((resource) => !existingResourceIds.has(resource._id)),
    [pages.items, existingResourceIds]
  );
  const showCreateCta = view === 'search' && Boolean(search.trim()) &&
    !pages.loading && !pages.error && !pages.hasMore && !pages.moreError && availableResources.length === 0;

  useEffect(() => {
    if (selectedResourceId && !availableResources.some((r) => r._id === selectedResourceId)) {
      setSelectedResourceId('');
    }
  }, [availableResources, selectedResourceId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedResourceId) return;
    if (isStatusRequired && !status) return;

    const payload = {
      resource_id: selectedResourceId,
      idempotency_key: idempotencyKey,
    };

    if (status) {
      payload.status = status;
    }

    onAdd(payload);
  };

  const handleOpenCreateView = () => {
    const trimmed = search.trim();
    const isUrlLike = looksLikeUrl(trimmed);
    setCreateName(isUrlLike ? '' : trimmed);
    setCreateUrl(isUrlLike ? trimmed : '');
    setCreateFieldErrors({});
    setCreateSubmitError('');
    setPlanLimitError('');
    setCreateIdempotencyKey(newItemIdempotencyKey());
    setView('create');
  };

  const handleCancelCreate = () => {
    setCreateFieldErrors({});
    setCreateSubmitError('');
    setPlanLimitError('');
    setView('search');
  };

  const validateCreateForm = () => {
    const errors = {};
    const trimmedName = createName.trim();
    const trimmedUrl = createUrl.trim();

    if (!trimmedName) {
      errors.name = 'Resource name is required';
    } else if (trimmedName.length < 5) {
      errors.name = 'Resource name must be at least 5 characters';
    } else if (trimmedName.length > 100) {
      errors.name = 'Resource name must be at most 100 characters';
    }

    if (!trimmedUrl) {
      errors.url = 'Resource URL is required';
    } else if (!isValidUrl(trimmedUrl)) {
      errors.url = 'Please enter a valid URL';
    }

    setCreateFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateSubmitError('');
    setPlanLimitError('');

    if (!validateCreateForm()) return;

    try {
      await onCreateAndAdd({
        name: createName.trim(),
        url: createUrl.trim(),
        idempotency_key: createIdempotencyKey,
      });
    } catch (err) {
      if (isPlanLimitError(err)) {
        const message = getPlanLimitMessage(err);
        setPlanLimitError(message);
        toast.error(message);
        return;
      }
      const message = isDuplicateResourceError(err)
        ? getDuplicateResourceMessage(err)
        : getCollectionErrorMessage(err, 'Failed to create resource.');
      setCreateSubmitError(message);
    }
  };

  const emptyMessage = pages.hasMore
    ? 'No eligible resources on this page. Load more to keep looking.'
    : search.trim()
      ? 'No resources match your search.'
      : 'No eligible resources remain. Search or create a new resource.';

  const createCtaLabel = looksLikeUrl(search)
    ? '+ Create and add this resource'
    : '+ Create a new resource and add';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl max-w-lg w-full p-5 sm:p-8 max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5 sm:mb-6">
          <h3 className="text-lg sm:text-xl font-semibold text-stone-900" style={{ fontFamily: 'var(--font-display)' }}>
            {view === 'create' ? 'Create Resource' : 'Add Resource'}
          </h3>
          <button type="button" onClick={onClose} className="p-2 text-stone-400 hover:text-stone-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {view === 'search' ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => pages.setSearch(e.target.value)}
                placeholder="Search your resources..."
                className="input pl-10 w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1.5">Resource</label>
              <select
                value={selectedResourceId}
                onChange={(e) => setSelectedResourceId(e.target.value)}
                className="input w-full"
                required
                disabled={pages.loading || Boolean(pages.error) || availableResources.length === 0}
              >
                <option value="">Select a resource</option>
                {availableResources.map((resource) => (
                  <option key={resource._id} value={resource._id}>
                    {resource.name}
                  </option>
                ))}
              </select>
              {pages.loading ? (
                <p role="status" className="mt-2 motion-safe:animate-pulse bg-stone-100 rounded px-3 py-2 text-xs text-stone-500">Loading resources...</p>
              ) : pages.error ? (
                <div role="alert" className="mt-2 text-xs text-red-600">{pages.error}{' '}
                  <button type="button" onClick={pages.retry} className="underline">Try again</button>
                </div>
              ) : availableResources.length === 0 && (
                <p className="text-xs text-stone-500 mt-2">{emptyMessage}</p>
              )}
              {pages.moreError && (
                <p role="alert" className="text-xs text-red-600 mt-2">{pages.moreError}</p>
              )}
              {pages.hasMore && (
                <button type="button" className="btn-secondary mt-2" onClick={pages.loadMore} disabled={pages.loadingMore || pages.throttled}>
                  {pages.loadingMore ? 'Loading...' : pages.moreError ? 'Retry loading more' : 'Load more resources'}
                </button>
              )}
              {showCreateCta && (
                <button
                  type="button"
                  onClick={handleOpenCreateView}
                  className="mt-2 text-sm font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
                >
                  {createCtaLabel}
                </button>
              )}
            </div>

            {itemStatuses.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1.5">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="input w-full"
                  required={isStatusRequired}
                >
                  {!isStatusRequired && <option value="">No status</option>}
                  {itemStatuses.map((itemStatus) => (
                    <option key={itemStatus} value={itemStatus}>
                      {itemStatus}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
              <button type="button" onClick={onClose} className="flex-1 btn-secondary justify-center" disabled={isAdding}>
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 btn-primary justify-center"
                disabled={isAdding || pages.loading || Boolean(pages.error) || !selectedResourceId || !availableResources.some((resource) => resource._id === selectedResourceId)}
              >
                {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Add to collection'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1.5">Resource Name</label>
              <input
                type="text"
                value={createName}
                onChange={(e) => {
                  setCreateName(e.target.value);
                  if (createFieldErrors.name) {
                    setCreateFieldErrors((prev) => ({ ...prev, name: '' }));
                  }
                }}
                className={`input w-full ${createFieldErrors.name ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20' : ''}`}
                placeholder="My Resource"
                disabled={isCreatingAndAdding}
              />
              {createFieldErrors.name && (
                <p className="flex items-center gap-1.5 text-red-600 mt-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-sm">{createFieldErrors.name}</span>
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1.5">Resource URL</label>
              <input
                type="url"
                value={createUrl}
                onChange={(e) => {
                  setCreateUrl(e.target.value);
                  if (createFieldErrors.url) {
                    setCreateFieldErrors((prev) => ({ ...prev, url: '' }));
                  }
                }}
                className={`input w-full ${createFieldErrors.url ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20' : ''}`}
                placeholder="https://example.com"
                disabled={isCreatingAndAdding}
              />
              {createFieldErrors.url && (
                <p className="flex items-center gap-1.5 text-red-600 mt-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-sm">{createFieldErrors.url}</span>
                </p>
              )}
            </div>

            {createSubmitError && (
              <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <p className="text-sm text-red-700">{createSubmitError}</p>
              </div>
            )}

            <PlanLimitBanner
              message={planLimitError}
              onDismiss={() => setPlanLimitError('')}
            />

            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={handleCancelCreate}
                className="flex-1 btn-secondary justify-center"
                disabled={isCreatingAndAdding}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 btn-primary justify-center"
                disabled={isCreatingAndAdding}
              >
                {isCreatingAndAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create & Add'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

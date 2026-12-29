import { Loader2, Search } from 'lucide-react';
import PublicListErrorState from './PublicListErrorState.jsx';

function Skeletons({ className, count = 6, label }) {
  return (
    <div role="status" aria-label={label} className={className}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" className="motion-safe:animate-pulse rounded-xl bg-white border border-stone-200 p-6 space-y-4">
          <div className="rounded bg-stone-200 h-4 w-1/4" />
          <div className="rounded bg-stone-200 h-5 w-3/4" />
          <div className="rounded bg-stone-100 h-4 w-full" />
          <div className="rounded bg-stone-100 h-4 w-2/3" />
        </div>
      ))}
    </div>
  );
}

function EmptyMatch({ entity, onClear }) {
  return (
    <div className="text-center py-14 px-4 rounded-xl bg-white border border-stone-200" role="status">
      <Search className="w-10 h-10 mx-auto mb-4 text-stone-400" />
      <h3 className="text-lg font-semibold text-stone-900 mb-2">No matching {entity} found</h3>
      <p className="text-stone-600 mb-5">No {entity} match your search or filters. Try changing them.</p>
      <button type="button" className="btn-secondary" onClick={onClear}>Clear filters</button>
    </div>
  );
}

export default function CursorListResults({ state, entity, className, empty, renderItem, getKey }) {
  const activeFilters = Boolean(state.search.trim() || state.status || state.tags.length);
  return (
    <section aria-label={`${entity} results`} aria-busy={state.loading || state.loadingMore}>
      {state.loading ? (
        <Skeletons label={`Loading ${entity}`} className={className} />
      ) : state.error ? (
        <div role="alert"><PublicListErrorState title={`Unable to load ${entity}`} description={state.error} onRetry={state.retry} /></div>
      ) : state.items.length === 0 ? (
        activeFilters ? <EmptyMatch entity={entity} onClear={state.clearFilters} /> : empty
      ) : (
        <>
          <p className="text-sm text-stone-500 mb-4" aria-live="polite">
            Showing {state.items.length} {state.items.length === 1 ? entity.slice(0, -1) : entity}{state.hasMore ? ' so far' : ''}
          </p>
          <div className={className}>
            {state.items.map((item) => <div key={getKey(item)} className="min-w-0">{renderItem(item)}</div>)}
          </div>
          {state.loadingMore && <div className="mt-6"><Skeletons label={`Loading more ${entity}`} className={className} count={3} /></div>}
          {state.moreError ? (
            <div role="alert" className="mt-6 bg-white rounded-lg border border-red-200 p-4 text-center">
              <p className="text-sm text-red-700 mb-3">{state.moreError}</p>
              <button type="button" className="btn-secondary" onClick={state.loadMore} disabled={state.loadingMore || state.throttled}>Retry loading more</button>
            </div>
          ) : state.hasMore && (
            <div className="mt-6 text-center">
              <button type="button" className="btn-secondary" onClick={state.loadMore} disabled={state.loadingMore || state.throttled}>
                {state.loadingMore && <Loader2 className="animate-spin w-4 h-4" />}
                {state.loadingMore ? 'Loading more...' : 'Load more'}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

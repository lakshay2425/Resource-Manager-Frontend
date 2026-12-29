import { Grid, List, Search, X } from 'lucide-react';

export default function CursorListFilters({
  state,
  searchLabel = 'Search names and descriptions...',
  showTags = false,
  showStatus = false,
  viewMode,
  onViewMode,
}) {
  const active = Boolean(state.search.trim() || state.status || state.tags.length);
  // Preserve selected tags if a mutation removes their final matching resource.
  const tagOptions = [...new Set([...state.availableTags, ...state.tags])].sort((a, b) => a.localeCompare(b));
  return (
    <div className="bg-white rounded-xl border border-stone-200 p-4 sm:p-6 mb-6 space-y-4">
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-400 pointer-events-none" />
        <input
          type="search"
          aria-label="Search names and descriptions"
          placeholder={searchLabel}
          value={state.search}
          onChange={(event) => state.setSearch(event.target.value)}
          className="input pl-12"
        />
      </div>
      {(showStatus || showTags || onViewMode || active) && (
        <div className="flex flex-wrap items-start gap-3">
          {showStatus && (
            <div className="flex gap-1 bg-stone-100 rounded-lg p-1" role="group" aria-label="Resource visibility">
              {[['', 'All'], ['private', 'Private'], ['public', 'Public']].map(([value, label]) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={state.status === value}
                  onClick={() => state.setStatus(value)}
                  className={`px-3 py-2 rounded-md text-sm font-medium ${state.status === value ? 'bg-white text-slate-800 shadow-sm' : 'text-stone-600 hover:text-stone-900'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {showTags && (
            <details className="relative min-w-0 max-w-full">
              <summary className="list-none cursor-pointer rounded-lg border border-stone-200 px-3 py-2.5 text-sm font-medium hover:bg-stone-50">
                Tags {state.tags.length > 0 && `(${state.tags.length} selected)`}
              </summary>
              <div className="mt-2 w-64 max-w-[75vw] max-h-64 overflow-y-auto rounded-lg border border-stone-200 bg-white p-3 space-y-2">
                <p className="text-xs text-stone-500">Match any selected tag</p>
                {tagOptions.length ? tagOptions.map((tag) => (
                  <label key={tag} className="flex gap-2 items-start text-sm text-stone-700 cursor-pointer break-all">
                    <input type="checkbox" checked={state.tags.includes(tag)} onChange={() => state.toggleTag(tag)} className="mt-0.5 shrink-0 accent-slate-700" />
                    {tag}
                  </label>
                )) : <p className="text-sm text-stone-500">No tags available.</p>}
              </div>
            </details>
          )}
          {active && (
            <button type="button" onClick={state.clearFilters} className="flex items-center gap-1.5 px-3 py-2.5 text-sm text-slate-700 hover:bg-stone-100 rounded-md">
              <X className="w-4 h-4" /> Clear filters
            </button>
          )}
          {onViewMode && (
            <div className="flex bg-stone-100 rounded-lg p-1 sm:ml-auto">
              {['grid', 'list'].map((mode) => (
                <button
                  type="button"
                  key={mode}
                  aria-label={`${mode} view`}
                  aria-pressed={viewMode === mode}
                  onClick={() => onViewMode(mode)}
                  className={`p-2 rounded-md ${viewMode === mode ? 'bg-white text-slate-700 shadow-sm' : 'text-stone-500 hover:text-stone-700'}`}
                >
                  {mode === 'grid' ? <Grid className="w-4 h-4" /> : <List className="w-4 h-4" />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {showTags && state.tags.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Selected tags">
          {state.tags.map((tag) => (
            <button type="button" key={tag} className="tag tag-primary max-w-full" title={`Remove tag ${tag}`} onClick={() => state.toggleTag(tag)}>
              <span className="truncate">#{tag}</span><X className="w-3 h-3 shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

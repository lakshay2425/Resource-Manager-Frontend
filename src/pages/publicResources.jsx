import { useState, useContext } from 'react';
import { Globe, Search } from 'lucide-react';
import { AuthContext } from '../context/AuthContext.jsx';
import ResourceCard from '../components/ResourceCard.jsx';
import CursorListFilters from '../components/CursorListFilters.jsx';
import CursorListResults from '../components/CursorListResults.jsx';
import { useCursorList } from '../hooks/useCursorList.js';
import { useBookmarkIds } from '../hooks/useBookmarkIds.js';
import { usePageSeo } from '../hooks/usePageSeo.js';
import { PUBLIC_ROUTES } from '../utilis/seo.js';

export default function PublicResourcesPage() {
  usePageSeo(PUBLIC_ROUTES.publicResources);
  const state = useCursorList('publicResources');
  const [viewMode, setViewMode] = useState('grid');
  const { isAuthenticated, gmail } = useContext(AuthContext);
  const { ids: bookmarkedIds, onBookmarkChange, ready: bookmarksReady } = useBookmarkIds(gmail, isAuthenticated);

  return (
    <div className="min-h-screen bg-stone-50">
      <div className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-stone-900" style={{ fontFamily: 'var(--font-display)' }}>Community Resources</h1>
              <p className="text-stone-600 mt-1">Discover resources shared by the community</p>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 text-slate-800 rounded-full self-start">
              <Globe className="w-4 h-4" />
              <span className="text-sm font-medium">Public Resources</span>
            </div>
          </div>
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <CursorListFilters state={state} showTags viewMode={viewMode} onViewMode={setViewMode} searchLabel="Search resource names and descriptions..." />
        <CursorListResults
          state={state}
          entity="resources"
          className={viewMode === 'grid' ? 'grid md:grid-cols-2 lg:grid-cols-3 gap-6 items-start' : 'space-y-4'}
          getKey={(resource) => resource._id}
          renderItem={(resource) => (
            <ResourceCard
              resource={resource}
              bookMarkedResourcesId={bookmarkedIds}
              isListView={viewMode === 'list'}
              onBookmarkChange={onBookmarkChange}
              showBookmark={isAuthenticated && bookmarksReady}
              titleAsLink
            />
          )}
          empty={
            <div className="text-center py-16">
              <div className="w-20 h-20 bg-stone-100 rounded-full flex items-center justify-center mx-auto mb-6">
                <Search className="w-10 h-10 text-stone-400" />
              </div>
              <h3 className="text-xl font-semibold text-stone-900 mb-2">No public resources yet</h3>
              <p className="text-stone-600">No public resources are available at the moment.</p>
            </div>
          }
        />
      </div>
    </div>
  );
}

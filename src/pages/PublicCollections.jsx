import { Link } from 'react-router-dom';
import { FolderOpen } from 'lucide-react';
import CollectionCard from '../components/collections/CollectionCard.jsx';
import CursorListFilters from '../components/CursorListFilters.jsx';
import CursorListResults from '../components/CursorListResults.jsx';
import { useCursorList } from '../hooks/useCursorList.js';
import { usePageSeo } from '../hooks/usePageSeo.js';
import { PUBLIC_ROUTES } from '../utilis/seo.js';

export default function PublicCollections() {
  usePageSeo(PUBLIC_ROUTES.publicCollections);
  const state = useCursorList('collections');

  return (
    <div className="min-h-screen bg-stone-50">
      <div className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900" style={{ fontFamily: 'var(--font-display)' }}>Public Collections</h1>
          <p className="text-stone-600 mt-1 text-sm sm:text-base">Discover curated resource lists shared by the community.</p>
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
        <CursorListFilters state={state} searchLabel="Search collection names and descriptions..." />
        <CursorListResults
          state={state}
          entity="collections"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6 items-start"
          getKey={(collection) => collection.id}
          renderItem={(collection) => <CollectionCard collection={collection} showOwner />}
          empty={
            <div className="text-center py-12 sm:py-16 px-4 bg-white rounded-xl border border-stone-200">
              <div className="w-16 h-16 bg-stone-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <FolderOpen className="w-8 h-8 text-stone-400" />
              </div>
              <h3 className="text-lg font-semibold text-stone-900 mb-2">No public collections yet</h3>
              <p className="text-stone-600 max-w-md mx-auto">When users share collections publicly, they will appear here.</p>
            </div>
          }
        />
        <p className="mt-8 text-center text-sm text-stone-500">
          Manage your own lists on{' '}
          <Link to="/collections" className="text-slate-700 hover:underline font-medium">My Collections</Link>
        </p>
      </div>
    </div>
  );
}

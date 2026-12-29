import { useContext } from 'react';
import { Bookmark, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import BookmarkCard from '../components/BookmarkCard.jsx';
import CursorListFilters from '../components/CursorListFilters.jsx';
import CursorListResults from '../components/CursorListResults.jsx';
import { useCursorList } from '../hooks/useCursorList.js';
import { AuthContext } from '../context/AuthContext.jsx';

export default function Bookmarks() {
  const navigate = useNavigate();
  const { gmail } = useContext(AuthContext);
  const state = useCursorList('bookmarks', gmail);

  return (
    <div className="min-h-screen bg-stone-50">
      <div className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900" style={{ fontFamily: 'var(--font-display)' }}>My Bookmarks</h1>
          <p className="text-stone-600 mt-1">Your saved resources in one place</p>
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <CursorListFilters state={state} searchLabel="Search bookmarked names and descriptions..." showTags showStatus />
        <CursorListResults
          state={state}
          entity="bookmarks"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          getKey={(bookmark) => bookmark._id}
          renderItem={(bookmark) => <BookmarkCard bookmark={bookmark} onRemoveBookmark={state.refresh} />}
          empty={
            <div className="flex flex-col items-center justify-center py-16">
              <div className="bg-white rounded-xl border border-stone-200 p-8 sm:p-12 max-w-lg w-full text-center">
                <div className="w-16 h-16 bg-stone-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Bookmark className="w-8 h-8 text-stone-400" />
                </div>
                <h2 className="text-xl font-semibold text-stone-900 mb-3">No bookmarks yet</h2>
                <p className="text-stone-600 mb-6 text-sm leading-relaxed">Browse available resources and save the ones you find useful.</p>
                <button onClick={() => navigate('/public-resources')} className="btn-primary">Browse Resources <ArrowRight className="w-4 h-4" /></button>
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
}

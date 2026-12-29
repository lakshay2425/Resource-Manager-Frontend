import { useState, useContext } from 'react';
import { Layers, AlertTriangle, Plus, Loader2 } from 'lucide-react';
import ResourceCard from '../components/ResourceCard.jsx';
import CursorListFilters from '../components/CursorListFilters.jsx';
import CursorListResults from '../components/CursorListResults.jsx';
import { CategoryIcon } from '../utilis/getCategoryIcon.jsx';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext.jsx';
import { handleDeleteResource } from '../utilis/deleteResource.js';
import { useCursorList } from '../hooks/useCursorList.js';
import { useBookmarkIds } from '../hooks/useBookmarkIds.js';

export default function AllResourcesPage() {
  const navigate = useNavigate();
  const { gmail } = useContext(AuthContext);
  const state = useCursorList('mine', gmail);
  const { ids: bookmarkedIds, onBookmarkChange, ready: bookmarksReady } = useBookmarkIds(gmail);
  const [viewMode, setViewMode] = useState('grid');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [resourceToDelete, setResourceToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const closeDeleteModal = () => {
    if (!isDeleting) {
      setShowDeleteModal(false);
      setResourceToDelete(null);
    }
  };
  const refreshAfterDelete = (resourceId) => {
    state.refresh();
    onBookmarkChange(resourceId, false);
  };

  return (
    <>
      <div className="min-h-screen bg-stone-50">
        <div className="bg-white border-b border-stone-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-stone-900" style={{ fontFamily: 'var(--font-display)' }}>My Resources</h1>
                <p className="text-stone-600 mt-1">Manage your private and public resources</p>
              </div>
              <button type="button" onClick={() => navigate('/createResource')} className="btn-primary self-start">
                <Plus className="w-4 h-4" /> Add Resource
              </button>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <CursorListFilters state={state} searchLabel="Search resource names and descriptions..." showTags showStatus viewMode={viewMode} onViewMode={setViewMode} />
          <CursorListResults
            state={state}
            entity="resources"
            className={viewMode === 'grid' ? 'grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6 items-start' : 'space-y-4'}
            getKey={(resource) => resource._id}
            renderItem={(resource) => (
              <ResourceCard
                resource={resource}
                bookMarkedResourcesId={bookmarkedIds}
                isListView={viewMode === 'list'}
                onBookmarkChange={onBookmarkChange}
                showBookmark={bookmarksReady}
                showStatus
                showEdit
                ownerName="You"
                ownerSubtitle={resource.status === 'private' ? 'Private Resource' : 'Public Resource'}
                onDelete={(resourceToRemove) => {
                  setShowDeleteModal(true);
                  setResourceToDelete(resourceToRemove);
                }}
              />
            )}
            empty={
              <div className="text-center py-16">
                <div className="w-20 h-20 bg-stone-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Layers className="w-10 h-10 text-stone-400" />
                </div>
                <h3 className="text-xl font-semibold text-stone-900 mb-2">No resources yet</h3>
                <p className="text-stone-600 mb-6 max-w-md mx-auto">You haven't created any resources yet. Start building your collection.</p>
                <button onClick={() => navigate('/createResource')} className="btn-primary"><Plus className="w-4 h-4" /> Add Resource</button>
              </div>
            }
          />
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && resourceToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={closeDeleteModal}
        >
          <div
            className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 sm:p-8 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex flex-col items-center text-center mb-6">
              <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle className="w-7 h-7 text-red-600" />
              </div>
              <h3 className="text-xl font-semibold text-stone-900 mb-2" style={{ fontFamily: 'var(--font-display)' }}>
                Delete Resource
              </h3>
              <p className="text-stone-600 text-sm">
                Are you sure you want to permanently delete <span className="font-medium text-stone-900">"{resourceToDelete.name}"</span>? This action cannot be undone.
              </p>
            </div>

            {/* Resource Preview */}
            <div className="bg-stone-50 rounded-lg p-4 mb-6">
              <div className="flex items-start gap-3">
                <span className={`tag tag-primary`}>
                  <CategoryIcon category={resourceToDelete.tags?.[0] || 'general'} className="w-3 h-3" />
                  <span>{resourceToDelete.tags?.[0] || 'Resource'}</span>
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-stone-900 truncate">{resourceToDelete.name}</p>
                  <p className="text-xs text-stone-500 mt-1 line-clamp-2">{resourceToDelete.description || 'No description yet'}</p>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={closeDeleteModal}
                disabled={isDeleting}
                className="flex-1 btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteResource(refreshAfterDelete, resourceToDelete, setIsDeleting, setShowDeleteModal, setResourceToDelete)}
                disabled={isDeleting}
                className="flex-1 px-6 py-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  'Delete Resource'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp, FolderOpen, Globe, GripVertical, Layers, Lock } from 'lucide-react';
import { getCollectionPath, formatUsernameForUrl } from '../../utilis/collectionUrls.js';

export default function CollectionCard({
  collection,
  showOwner = false,
  ownerUsername,
  canReorder = false,
  isFirst = false,
  isLast = false,
  isReordering = false,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragOver,
  onDrop,
}) {
  const isPublic = collection.visibility === 'public';
  const username = formatUsernameForUrl(ownerUsername || collection.owner?.username);
  const slug = collection.slug;
  const href = isPublic && username && slug
    ? getCollectionPath(username, slug)
    : `/collections/id/${collection.id}`;

  return (
    <article
      draggable={canReorder}
      onDragStart={(event) => onDragStart?.(event, collection.id)}
      onDragOver={(event) => onDragOver?.(event, collection.id)}
      onDrop={(event) => onDrop?.(event, collection.id)}
      className={`group relative bg-white rounded-xl border border-stone-200 hover:border-stone-300 hover:shadow-lg transition-all duration-300 active:bg-stone-50 ${
        canReorder ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      {canReorder && (
        <div className="absolute top-4 left-4 text-stone-300 group-hover:text-stone-400 transition-colors">
          <GripVertical className="w-5 h-5" />
        </div>
      )}

      <Link to={href} className={`block p-4 sm:p-6 ${canReorder ? 'pl-12 sm:pl-14' : ''}`}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="p-2.5 bg-indigo-50 rounded-lg group-hover:bg-indigo-100 transition-colors">
            <FolderOpen className="w-5 h-5 text-indigo-600" />
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
              isPublic ? 'bg-amber-50 text-slate-800' : 'bg-stone-100 text-stone-600'
            }`}
          >
            {isPublic ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
            {isPublic ? 'Public' : 'Private'}
          </span>
        </div>

        <h3
          className="text-lg font-semibold text-stone-900 leading-snug line-clamp-2 group-hover:text-slate-700 transition-colors"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {collection.name}
        </h3>

        {collection.description?.trim() && (
          <p className="mt-2 text-sm text-stone-600 line-clamp-2">{collection.description}</p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-stone-500">
          <span className="inline-flex items-center gap-1">
            <Layers className="w-3.5 h-3.5" />
            {collection.item_count ?? 0} items
          </span>
        </div>

      </Link>
      {showOwner && collection.owner?.name && (
        <p className="px-4 pb-4 sm:px-6 sm:pb-6 -mt-2 text-xs text-stone-500">
          by{' '}
          {collection.owner.username ? (
            <Link to={`/${collection.owner.username}`} className="font-medium text-stone-700 hover:text-slate-700 hover:underline">
              @{collection.owner.username}
            </Link>
          ) : (
            <span className="font-medium text-stone-700">{collection.owner.name}</span>
          )}
        </p>
      )}
    </article>
  );
}

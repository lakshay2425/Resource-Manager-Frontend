import { useState } from 'react';
import { ExternalLink, GripVertical, Trash2, AlertTriangle, ChevronUp, ChevronDown } from 'lucide-react';
import TagBadge from '../TagBadge.jsx';

export default function CollectionItemRow({
  item,
  itemStatuses,
  isOwner,
  isFirst,
  isLast,
  onStatusChange,
  onTitleChange,
  onRemove,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragOver,
  onDrop,
  isUpdating,
  isRemoving,
}) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [title, setTitle] = useState(item.resource_title ?? '');
  const resource = item.resource;
  const itemStatus = item.status || null;
  

  return (
    <article
      draggable={isOwner}
      onDragStart={(e) => onDragStart?.(e, item.id)}
      onDragOver={(e) => onDragOver?.(e, item.id)}
      onDrop={(e) => onDrop?.(e, item.id)}
      className={`group relative flex flex-col bg-white rounded-xl border border-stone-200 hover:border-stone-300 transition-all duration-300 hover:shadow-lg p-5 sm:p-6 ${
        isOwner ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      {isOwner && (
        <div className="absolute top-4 left-4 text-stone-300 group-hover:text-stone-400 transition-colors">
          <GripVertical className="w-5 h-5" />
        </div>
      )}

      {itemStatus && (
        <TagBadge
          category={itemStatus}
          absolute
          className="bg-amber-50 text-slate-800 rounded-md px-2.5 py-1"
        />
      )}

      <div className={`flex flex-col gap-3 min-w-0 flex-1 ${isOwner ? 'pl-6' : ''} ${itemStatus ? 'pr-20 sm:pr-24' : ''}`}>
        {isOwner && (
          <div className="flex items-center justify-between gap-2 sm:hidden -ml-6">
            <span className="text-xs font-medium text-stone-500">Reorder</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => onMoveUp?.(item.id)}
                disabled={isFirst || isUpdating}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-stone-200 rounded-lg disabled:opacity-40 active:bg-stone-50"
                aria-label="Move up"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                Up
              </button>
              <button
                type="button"
                onClick={() => onMoveDown?.(item.id)}
                disabled={isLast || isUpdating}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-stone-200 rounded-lg disabled:opacity-40 active:bg-stone-50"
                aria-label="Move down"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                Down
              </button>
            </div>
          </div>
        )}

        {resource ? (
          <>
            <h4
              className="text-lg font-semibold text-stone-900 leading-snug line-clamp-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {item.resource_title || resource.name}
            </h4>
            {isOwner && (editingTitle ? (
              <form onSubmit={async (event) => { event.preventDefault(); if (await onTitleChange(item.id, title.trim() || null)) setEditingTitle(false); }} className="flex flex-wrap gap-2">
                <label className="sr-only" htmlFor={`title-${item.id}`}>Collection title</label>
                <input id={`title-${item.id}`} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} placeholder={resource.name} className="input flex-1 min-w-0" />
                <button type="submit" disabled={isUpdating} className="text-sm font-medium text-slate-700">Save</button>
                <button type="button" onClick={() => { setTitle(item.resource_title ?? ''); setEditingTitle(false); }} className="text-sm text-stone-500">Cancel</button>
              </form>
            ) : <button type="button" onClick={() => setEditingTitle(true)} className="text-sm text-slate-700 self-start hover:underline">Edit collection title</button>)}
            {resource.description?.trim() && (
              <p className="text-sm text-stone-600 leading-relaxed line-clamp-2">{resource.description}</p>
            )}
          </>
        ) : (
          <div className="flex items-start gap-2 text-amber-800">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-medium text-sm break-words">
                {item.is_resource_owner
                  ? 'You deleted this resource'
                  : 'This resource was deleted by its owner'}
              </p>
              <p className="text-xs text-stone-500 mt-1">This item remains in your collection order.</p>
            </div>
          </div>
        )}
      </div>

      <div className={`flex flex-col gap-2.5 shrink-0 ${itemStatus  ? 'pt-4 mt-1 border-t border-stone-100' : 'pt-3 mt-1 border-t border-stone-100'}`}>
        {isOwner && itemStatuses.length > 0 && (
          <select
            value={item.status ?? ''}
            onChange={(e) => onStatusChange(item.id, e.target.value)}
            disabled={isUpdating}
            className="input text-sm py-2.5 w-full"
            aria-label={`Status for ${resource?.name ?? 'collection item'}`}
          >
            {!item.status && <option value="">Select a status</option>}
            {itemStatuses.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        )}

        <div className="flex items-center gap-2">
          {resource?.sourceLink && (
            <a
              href={resource.sourceLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2 bg-slate-700 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors"
            >
              Visit
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          )}

          {isOwner && (
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              disabled={isRemoving}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors disabled:opacity-50 ${
                resource?.sourceLink ? '' : 'flex-1'
              }`}
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              Remove
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

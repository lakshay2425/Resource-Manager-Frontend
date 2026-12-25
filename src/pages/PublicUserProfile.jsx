import { useContext, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Layers, Loader2, RefreshCw } from 'lucide-react';
import { AuthContext } from '../context/AuthContext.jsx';
import ResourceCard from '../components/ResourceCard.jsx';
import CollectionCard from '../components/collections/CollectionCard.jsx';
import { getPublicUserProfile } from '../api/usersApi.js';
import { usePageSeo } from '../hooks/usePageSeo.js';

export default function PublicUserProfile() {
  const { username = '' } = useParams();
  const { isAuthenticated } = useContext(AuthContext);
  const [activeTab, setActiveTab] = useState('resources');
  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  usePageSeo(profile ? {
    path: `/${username}`,
    title: `${profile.name} (@${profile.username}) — ResourceHub`,
    description: `Explore public resources and collections shared by ${profile.name} on ResourceHub.`,
  } : null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setHasError(false);
    getPublicUserProfile(username)
      .then((result) => { if (active) setProfile(result); })
      .catch(() => { if (active) setHasError(true); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [username]);

  const retry = () => {
    setIsLoading(true);
    setHasError(false);
    getPublicUserProfile(username)
      .then(setProfile)
      .catch(() => setHasError(true))
      .finally(() => setIsLoading(false));
  };

  const resources = profile?.resources ?? [];
  const collections = profile?.collections ?? [];
  const shownItems = activeTab === 'resources' ? resources : collections;

  return (
    <main className="min-h-screen bg-stone-50">
      <header className="bg-white border-b border-stone-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <p className="text-sm font-medium text-slate-700">ResourceHub community profile</p>
          <h1 className="mt-1 text-3xl font-bold text-stone-900" style={{ fontFamily: 'var(--font-display)' }}>
            {profile?.name ?? `@${username}`}
          </h1>
          <p className="mt-1 text-stone-600">@{profile?.username ?? username}</p>
        </div>
      </header>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex gap-2 border-b border-stone-200 mb-6" role="tablist" aria-label="Public profile content">
          {[
            { id: 'resources', label: 'Resources', count: resources.length },
            { id: 'collections', label: 'Collections', count: collections.length },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3 border-b-2 text-sm font-medium transition-colors ${activeTab === tab.id ? 'border-slate-700 text-slate-800' : 'border-transparent text-stone-500 hover:text-stone-800'}`}
            >
              {tab.label} <span className="ml-1 text-xs">{tab.count}</span>
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="py-20 flex justify-center"><Loader2 className="w-9 h-9 animate-spin text-slate-700" /></div>
        ) : hasError ? (
          <div className="rounded-xl border border-stone-200 bg-white p-8 text-center">
            <h2 className="font-semibold text-stone-900">Unable to load this profile</h2>
            <p className="mt-1 text-sm text-stone-600">The profile may not exist, or the request may have failed.</p>
            <button type="button" onClick={retry} className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <RefreshCw className="w-4 h-4" /> Try again
            </button>
          </div>
        ) : shownItems.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white p-10 text-center">
            <Layers className="mx-auto w-8 h-8 text-stone-400" />
            <p className="mt-3 font-medium text-stone-800">No public {activeTab} yet</p>
          </div>
        ) : activeTab === 'resources' ? (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5 items-start">
            {resources.map((resource) => (
              <ResourceCard
                key={resource._id}
                resource={{ ...resource, username: profile.username, status: 'public' }}
                ownerName={profile.name}
                showBookmark={isAuthenticated}
                titleAsLink
              />
            ))}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5 items-start">
            {collections.map((collection) => (
              <CollectionCard
                key={collection.id}
                collection={{
                  ...collection,
                  visibility: 'public',
                  owner: { name: profile.name, username: profile.username },
                }}
                showOwner
              />
            ))}
          </div>
        )}

        <p className="mt-8 text-center text-sm text-stone-500">
          Explore more community links in <Link to="/public-resources" className="font-medium text-slate-700 hover:underline">public resources</Link>.
        </p>
      </section>
    </main>
  );
}

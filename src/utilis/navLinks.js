import {
  Home,
  FolderOpen,
  Layers,
  Bookmark,
  FileText,
  PlusCircle,
  Inbox,
} from 'lucide-react';

export const buildInPublicCollection = {
  href: '/collections/lakshay-mahajan/resource-hub-build-in-public-series',
  label: 'Build in public series',
  heroLabel: 'Follow the build',
  pricingNote: 'We build in public — see the series',
};

export const discoverLinks = [
  {
    href: '/public-resources',
    label: 'Community resources',
    icon: Home,
    description: 'Browse community resources',
  },
  {
    href: '/collections/public',
    label: 'Public collections',
    icon: FolderOpen,
    description: 'Browse public collections',
  },
];

export const myLibraryLinks = [
  {
    href: '/share/drafts',
    label: 'Shared drafts',
    icon: Inbox,
    description: 'Review links waiting on this device',
  },
  {
    href: '/resources',
    label: 'My resources',
    icon: Layers,
    description: 'View and manage your resources',
  },
  {
    href: '/collections',
    label: 'My collections',
    icon: FolderOpen,
    description: 'Organize resources into collections',
  },
  {
    href: '/bookmarks',
    label: 'Saved bookmarks',
    icon: Bookmark,
    description: 'View your saved bookmarks',
  },
  {
    href: '/documents',
    label: 'Documents',
    icon: FileText,
    description: 'Manage your uploaded documents',
  },
];

export const myLibraryFooterLinks = [
  ...myLibraryLinks,
  {
    href: '/createResource',
    label: 'Add a resource',
    icon: PlusCircle,
    description: 'Create a new resource',
  },
];

export function isNavLinkActive(pathname, href) {
  if (href === '/collections') {
    return (
      pathname === '/collections' ||
      pathname === '/collections/new'
    );
  }
  return pathname === href;
}

export function isNavGroupActive(pathname, links) {
  return links.some((link) => isNavLinkActive(pathname, link.href));
}

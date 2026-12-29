import axiosInstance from '../utilis/Axios.jsx';
import { buildListParams, normalizeListPage } from '../utilis/cursorList.js';

const endpoints = {
  mine: ['/resources', 'data'],
  publicResources: ['/resources/publicResources', 'data'],
  collections: ['/collections/public', 'collections'],
  bookmarks: ['/bookmarks', 'bookMarkedResouces'],
};

export async function fetchCursorPage(list, { signal, ...criteria }) {
  const [url, field] = endpoints[list];
  const response = await axiosInstance.get(url, { signal, params: buildListParams(criteria) });
  return normalizeListPage(response.data, field);
}

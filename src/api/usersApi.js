import axiosInstance from '../utilis/Axios.jsx';

export const exchangeAuthToken = async ({ token, name }) => {
  const { data } = await axiosInstance.post("/auth/exchange", { token, name });
  return data;
};

export const logoutResourceHubSession = async () => {
  const { data } = await axiosInstance.post("/auth/logout", null);
  return data;
};

export const verifyResourceHubSession = async () => {
  const { data } = await axiosInstance.get('/auth/session');
  return data;
};

export const syncPlanCookie = async () => verifyResourceHubSession();

export const updateUsername = async (username) => {
  const { data } = await axiosInstance.patch('/users/username', { username });
  return data;
};

export const getPublicUserProfile = async (username) => {
  const { data } = await axiosInstance.get(`/users/public/${encodeURIComponent(username)}`);
  return data.profile;
};

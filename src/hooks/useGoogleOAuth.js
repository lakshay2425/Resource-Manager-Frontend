import { useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useGoogleLogin } from '@react-oauth/google';
import { AuthContext } from '../context/AuthContext.jsx';
import toast from 'react-hot-toast';
import axios from 'axios';
import { useLocalStorageState } from './useLocalStorage.js';
import { exchangeAuthToken } from '../api/usersApi.js';

export const useGoogleAuth = () => {
  const {
    setIsAuthenticated,
    setGmail,
    setUserId,
    setName,
    setUsername,
    setPlan,
    setIsLoading,
    clearSession,
    openUsernameSetup,
  } = useContext(AuthContext);
  const authService = import.meta.env.VITE_AUTH_URL;
  const navigate = useNavigate();
  const location = useLocation();
  // eslint-disable-next-line no-unused-vars
  const [user, setUser] = useLocalStorageState('userInfo', null);

  const googleResponse = async (authResult) => {
    setIsLoading(true);
    try {
      const businessName = 'Resource Manager';
      if (!authResult?.code) {
        clearSession();
        setUser(null);
        toast.error('Unable to complete sign-in. Please try again.');
        return;
      }

      const callbackResponse = await axios.get(
        `${authService}/auth/google/callback?code=${authResult.code}&businessName=${businessName}`,
        { withCredentials: true }
      );
      const { authToken, userInfo } = callbackResponse.data ?? {};

      if (!authToken || typeof authToken !== 'string') {
        clearSession();
        setUser(null);
        toast.error('Unable to complete sign-in. Please try again.');
        return;
      }

      const exchangeResult = await exchangeAuthToken({
        token: authToken,
        name: userInfo?.name,
      });
      const account = exchangeResult?.user;
      if (!account?.id || !account.email) {
        throw new Error('Resource Hub authentication response was incomplete.');
      }

      const name = account.name ?? userInfo.name ?? '';
      const profileImage = userInfo.profileImage;
      const localUsername = account.username ?? '';

      setUser({ profilePic: profileImage, username: localUsername, name, accountId: account.id });
      setGmail(account.email);
      setUserId(account.id);
      setName(name);
      setUsername(localUsername);
      setIsAuthenticated(true);
      setPlan(exchangeResult.plan ?? "free");

      if (!account.username) {
        openUsernameSetup(account.suggestedUsername);
      }

      toast.success('LoggedIn Successfully');
      navigate(location.pathname === '/share/drafts' ? '/share/drafts' : '/');
    } catch (error) {
      const status = error?.response?.status;
      console.error('Resource Hub authentication failed.', status);
      const message = [400, 401, 404].includes(status)
        ? error.response?.data?.message ?? 'Unable to complete sign-in. Please try again.'
        : 'Something went wrong!';
      clearSession();
      setUser(null);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleError = (error) => {
    if (error.error === 'popup_closed_by_user' || error.error === 'access_denied') {
      toast.error('Account selection canceled.');
    } else {
      console.error('Google Login Error:', error);
      toast.error('Google login failed.');
    }
  };

  const handleGoogleLogin = useGoogleLogin({
    onSuccess: googleResponse,
    onError: handleGoogleError,
    flow: 'auth-code',
  });

  return { handleGoogleLogin };
};

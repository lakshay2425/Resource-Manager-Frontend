import { createContext, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  logoutResourceHubSession,
  verifyResourceHubSession,
} from '../api/usersApi.js';
import { registerTokenAuthFailureHandler } from '../utilis/authSession.js';
import {
  registerUsernameSetupRequiredHandler,
} from '../utilis/usernameSetup.js';
import UsernameSetupModal from '../components/UsernameSetupModal.jsx';

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext();

const readStoredUserInfo = () => {
  try {
    const item = localStorage.getItem('userInfo');
    return item ? JSON.parse(item) : null;
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [gmail, setGmail] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [plan, setPlan] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUsernameSetupOpen, setIsUsernameSetupOpen] = useState(false);
  const [suggestedUsername, setSuggestedUsername] = useState('');

  const clearSession = useCallback(() => {
    localStorage.removeItem('userInfo');
    setIsAuthenticated(false);
    setGmail('');
    setName('');
    setUsername('');
    setPlan(null);
    setIsUsernameSetupOpen(false);
  }, []);

  const openUsernameSetup = useCallback((suggestion = '') => {
    sessionStorage.removeItem('rh_username_setup_dismissed');
    setSuggestedUsername(suggestion ?? '');
    setIsUsernameSetupOpen(true);
  }, []);

  const dismissUsernameSetup = useCallback(() => {
    sessionStorage.setItem('rh_username_setup_dismissed', 'true');
    setIsUsernameSetupOpen(false);
  }, []);

  const handleUsernameConfigured = useCallback((configuredUsername) => {
    setUsername(configuredUsername);
    setIsUsernameSetupOpen(false);
    sessionStorage.removeItem('rh_username_setup_dismissed');
    const stored = readStoredUserInfo() ?? {};
    localStorage.setItem('userInfo', JSON.stringify({
      ...stored,
      name: stored.name ?? name,
      username: configuredUsername,
    }));
    toast.success('Username configured. You can now make resources and collections public.');
  }, [name]);

  const handleTokenAuthFailure = useCallback(async () => {
    try {
      await logoutResourceHubSession();
    } catch (error) {
      console.error('Resource Hub logout after auth failure failed.', error?.response?.status);
    } finally {
      clearSession();
      navigate('/');
      toast.error('Your session has expired. Please log in again.');
    }
  }, [clearSession, navigate]);

  useEffect(() => {
    registerTokenAuthFailureHandler(handleTokenAuthFailure);
  }, [handleTokenAuthFailure]);

  useEffect(() => {
    registerUsernameSetupRequiredHandler(openUsernameSetup);
    return () => registerUsernameSetupRequiredHandler(null);
  }, [openUsernameSetup]);

  const checkAuthStatus = async () => {
    const logoutAfterVerificationFailure = async () => {
      try {
        await logoutResourceHubSession();
      } catch (logoutError) {
        console.error(
          'Resource Hub logout after session verification failure failed.',
          logoutError?.response?.status
        );
      } finally {
        clearSession();
      }
    };

    try {
      const session = await verifyResourceHubSession();
      const account = session?.user;
      if (session?.authenticated && account?.email) {
        const stored = readStoredUserInfo();
        const resolvedName = account.name ?? stored?.name ?? '';
        const resolvedUsername = account.username ?? '';

        setIsAuthenticated(true);
        setGmail(account.email);
        setName(resolvedName);
        setUsername(resolvedUsername);
        setPlan(account.plan ?? "free");
        localStorage.setItem('userInfo', JSON.stringify({
          ...(stored ?? {}),
          name: resolvedName,
          username: resolvedUsername,
        }));
        if (
          !account.usernameConfigured &&
          sessionStorage.getItem('rh_username_setup_dismissed') !== 'true'
        ) {
          setSuggestedUsername(account.suggestedUsername ?? '');
          setIsUsernameSetupOpen(true);
        }
      } else {
        await logoutAfterVerificationFailure();
      }
    } catch (error) {
      const status = error?.response?.status;
      if (![400, 401, 404].includes(status)) {
        console.error('Failed to restore Resource Hub session.', status);
      }
      await logoutAfterVerificationFailure();
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkAuthStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const authContextValue = {
    isAuthenticated,
    isLoading,
    setIsLoading,
    gmail,
    setGmail,
    name,
    setName,
    username,
    setUsername,
    plan,
    setPlan,
    setIsAuthenticated,
    clearSession,
    openUsernameSetup,
  };

  return (
    <AuthContext.Provider value={authContextValue}>
      {children}
      <UsernameSetupModal
        isOpen={isUsernameSetupOpen}
        suggestedUsername={suggestedUsername}
        onConfigured={handleUsernameConfigured}
        onDismiss={dismissUsernameSetup}
      />
    </AuthContext.Provider>
  );
};

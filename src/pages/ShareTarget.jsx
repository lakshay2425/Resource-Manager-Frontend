import { useContext, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthContext } from '../context/AuthContext.jsx';
import { normalizeSharedResource, savePendingResourceCapture } from '../utilis/shareCapture.js';

export default function ShareTarget() {
  const { isAuthenticated, isLoading } = useContext(AuthContext);
  const location = useLocation();
  const navigate = useNavigate();
  const handled = useRef(false);

  useEffect(() => {
    if (isLoading || handled.current) return;
    handled.current = true;

    const params = new URLSearchParams(location.search);
    const capture = normalizeSharedResource({
      title: params.get('title') ?? '',
      text: params.get('text') ?? '',
      url: params.get('url') ?? '',
    });

    if (!capture) {
      toast.error('The shared item did not include a usable web link.');
      navigate('/', { replace: true });
      return;
    }

    if (!savePendingResourceCapture(capture)) {
      toast.error('Unable to store the shared link in this browser.');
      navigate('/', { replace: true });
      return;
    }
    if (isAuthenticated) {
      navigate('/createResource', { replace: true });
      return;
    }

    toast('Sign in to review and save this resource.', { icon: '🔐' });
    navigate('/', { replace: true });
  }, [isAuthenticated, isLoading, location.search, navigate]);

  return (
    <div className="min-h-screen bg-stone-50 flex items-center justify-center">
      <Loader2 className="w-8 h-8 text-slate-700 animate-spin" aria-label="Opening shared resource" />
    </div>
  );
}

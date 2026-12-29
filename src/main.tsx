import { StrictMode, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/gabarito/wght.css';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './styles.css';
import { supabase } from './lib/supabase';
import { SessionProvider, useSession } from './lib/session';
import { SaveProvider } from './components/SaveDialog';
import { Shell } from './components/Shell';
import { Notice, ToastProvider, useToast } from './components/ui';
import Auth from './pages/Auth';
import BoardPage from './pages/BoardPage';
import Home from './pages/Home';
import NewTile from './pages/NewTile';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import TilePage from './pages/TilePage';

function Private({ children }: { children: ReactNode }) {
  const { ready, userId } = useSession();
  const location = useLocation();
  if (!ready) return null;
  return userId ? children : <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />;
}

/** App-wide events: a new version is ready, or someone opened a password reset link. */
function Watchers() {
  const toast = useToast();
  const navigate = useNavigate();
  useEffect(() => {
    const update = registerSW({
      onNeedRefresh: () => toast('A new version of Tessel is ready', { sticky: true, action: { label: 'Reload', run: () => void update(true) } }),
    });
  }, [toast]);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') navigate('/new-password', { replace: true }); });
    return () => data.subscription.unsubscribe();
  }, [navigate]);
  return null;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <ToastProvider>
          <SaveProvider>
            <Watchers />
            <Routes>
              <Route element={<Shell />}>
                <Route index element={<Home />} />
                <Route path="tile/:id" element={<TilePage />} />
                <Route path="u/:username" element={<Profile />} />
                <Route path="board/:id" element={<BoardPage />} />
                <Route path="new" element={<Private><NewTile /></Private>} />
                <Route path="settings" element={<Private><Settings /></Private>} />
                <Route path="join" element={<Auth mode="join" />} />
                <Route path="sign-in" element={<Auth mode="sign-in" />} />
                <Route path="forgot" element={<Auth mode="forgot" />} />
                <Route path="new-password" element={<Auth mode="new-password" />} />
                <Route path="*" element={<Notice title="There’s no page here"><Link className="button" to="/">Go to the wall</Link></Notice>} />
              </Route>
            </Routes>
          </SaveProvider>
        </ToastProvider>
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);

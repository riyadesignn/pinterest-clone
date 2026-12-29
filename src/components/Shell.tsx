import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CircleUserRound, Download, LayoutGrid, LogOut, Plus, Search, Settings } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/session';
import { clearFeeds } from '../lib/feeds';
import { useInstall, useOnline, useScrollMemory } from '../lib/hooks';
import { Avatar, Dialog } from './ui';

export function Shell() {
  useScrollMemory();
  const online = useOnline();
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <TopBar />
      {!online && <p className="offline" role="status">You’re offline. Tiles you’ve already seen may still show.</p>}
      <main id="main"><Outlet /></main>
      <TabBar />
    </>
  );
}

function TopBar() {
  const { ready, userId, profile } = useSession();
  return (
    <header className="topbar">
      <Link className="wordmark" to="/" aria-label="Tessel home">
        <img src="/favicon.svg" alt="" width="34" height="34" /><span>Tessel</span>
      </Link>
      <SearchBox />
      <nav className="topnav" aria-label="Account">
        {ready && (userId ? (
          <>
            <Link className="button wide-only" to="/new"><Plus size={18} />Add tile</Link>
            {profile && <AccountMenu />}
          </>
        ) : (
          <>
            <Link className="button quiet" to="/sign-in">Sign in</Link>
            <Link className="button wide-only" to="/join">Join</Link>
          </>
        ))}
      </nav>
    </header>
  );
}

function SearchBox() {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const current = pathname === '/' ? params.get('q') ?? '' : '';
  const [text, setText] = useState(current);
  useEffect(() => setText(current), [current]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const query = text.trim();
    navigate(query ? `/?${new URLSearchParams({ q: query })}` : '/');
    (document.activeElement as HTMLElement | null)?.blur();
  };
  return (
    <form className="search" role="search" onSubmit={submit}>
      <Search size={18} aria-hidden="true" />
      <input id="search" type="search" aria-label="Search tiles" placeholder="Search tiles" value={text} enterKeyHint="search" onChange={(event) => setText(event.target.value)} />
    </form>
  );
}

function AccountMenu() {
  const { profile } = useSession();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState(false);
  const { canPrompt, needsAppleSteps, install } = useInstall();
  useEffect(() => setOpen(false), [pathname]);
  if (!profile) return null;
  return (
    <div className="account" onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <button type="button" className="avatar-button" aria-expanded={open} aria-label="Your account" onClick={() => setOpen(!open)}>
        <Avatar person={profile} size={38} />
      </button>
      {open && (
        <div className="menu" tabIndex={-1}>
          <Link to={`/u/${profile.username}`}><CircleUserRound size={18} />Your profile</Link>
          <Link to="/settings"><Settings size={18} />Edit profile</Link>
          {canPrompt && <button type="button" onClick={() => void install()}><Download size={18} />Install app</button>}
          {needsAppleSteps && <button type="button" onClick={() => { setOpen(false); setSteps(true); }}><Download size={18} />Install app</button>}
          <button type="button" onClick={async () => { await supabase.auth.signOut({ scope: 'local' }); clearFeeds(); navigate('/'); }}><LogOut size={18} />Sign out</button>
        </div>
      )}
      {steps && (
        <Dialog title="Install Tessel" onClose={() => setSteps(false)}>
          <ol className="steps">
            <li>Tap the Share button in your browser.</li>
            <li>Choose “Add to Home Screen”.</li>
            <li>Tap “Add”.</li>
          </ol>
        </Dialog>
      )}
    </div>
  );
}

function TabBar() {
  const { profile, userId } = useSession();
  return (
    <nav className="tabbar" aria-label="Main">
      <NavLink to="/" end><LayoutGrid /><span>Wall</span></NavLink>
      <NavLink to="/new"><Plus /><span>Add tile</span></NavLink>
      <NavLink to={userId ? (profile ? `/u/${profile.username}` : '/settings') : '/sign-in'}><CircleUserRound /><span>You</span></NavLink>
    </nav>
  );
}

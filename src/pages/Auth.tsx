import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { usernameTaken } from '../lib/api';
import { useTitle } from '../lib/hooks';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import { Motif } from '../components/Motif';
import { useToast } from '../components/ui';

type Mode = 'join' | 'sign-in' | 'forgot' | 'new-password';
const COPY: Record<Mode, { title: string; button: string }> = {
  join: { title: 'Start your boards', button: 'Create account' },
  'sign-in': { title: 'Sign in', button: 'Sign in' },
  forgot: { title: 'Reset your password', button: 'Email me a link' },
  'new-password': { title: 'Choose a new password', button: 'Save password' },
};

function explain(message: string) {
  if (/invalid login/i.test(message)) return 'That email and password don’t match. Check both, or reset your password.';
  if (/not confirmed/i.test(message)) return 'Confirm your email first. The link is in your inbox.';
  if (/rate limit|security purposes/i.test(message)) return 'Too many emails were sent just now. Wait a few minutes and try again.';
  if (/not authorized/i.test(message)) return 'Confirmation emails can’t reach that address yet. The app’s owner needs to finish email setup.';
  return message;
}

export default function Auth({ mode }: { mode: Mode }) {
  const { title, button } = COPY[mode];
  useTitle(title);
  const { userId, ready } = useSession();
  const { state } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const from = (state as { from?: string } | null)?.from ?? '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setError(''); setSent(false); }, [mode]);

  if (ready && userId && mode !== 'new-password') return <Navigate to={from} replace />;
  if (ready && !userId && mode === 'new-password') {
    return <div className="auth"><Motif columns={6} rows={8} seed={23} /><div className="stack"><h1>This link has expired</h1><p>Ask for a new one and open it within the hour.</p><Link className="button" to="/forgot">Reset your password</Link></div></div>;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'join') {
        if (await usernameTaken(username)) throw new Error('That username is taken. Try another.');
        const { data, error: failed } = await supabase.auth.signUp({ email, password, options: { data: { username, display_name: username }, emailRedirectTo: location.origin } });
        if (failed) throw failed;
        if (data.user?.identities?.length === 0) throw new Error('That email already has an account. Sign in instead.');
        if (!data.session) setSent(true);
      } else if (mode === 'sign-in') {
        const { error: failed } = await supabase.auth.signInWithPassword({ email, password });
        if (failed) throw failed;
      } else if (mode === 'forgot') {
        const { error: failed } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/new-password` });
        if (failed) throw failed;
        setSent(true);
      } else {
        const { error: failed } = await supabase.auth.updateUser({ password });
        if (failed) throw failed;
        toast('Password saved');
        navigate('/', { replace: true });
      }
    } catch (cause) {
      setError(explain((cause as Error).message));
    }
    setBusy(false);
  };

  return (
    <div className="auth">
      <Motif columns={6} rows={8} seed={23} />
      {sent ? (
        <div className="stack" role="status">
          <h1>Check your email</h1>
          <p>{mode === 'join' ? <>We sent a link to <strong>{email}</strong>. Open it to finish creating your account.</> : <>If <strong>{email}</strong> has an account, a reset link is on its way.</>}</p>
          <Link className="button quiet" to="/sign-in">Go to sign in</Link>
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          <h1>{title}</h1>
          {mode === 'join' && (
            <div className="field"><label htmlFor="username">Username</label>
              <input id="username" required pattern="[a-z0-9_]{3,24}" title="3 to 24 lowercase letters, numbers or underscores" autoComplete="username" autoCapitalize="none" value={username} onChange={(event) => setUsername(event.target.value.toLowerCase())} />
              <span className="muted small">3 to 24 letters, numbers or underscores</span></div>
          )}
          {mode !== 'new-password' && <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value.trim())} /></div>}
          {mode !== 'forgot' && (
            <div className="field"><label htmlFor="password">Password</label>
              <input id="password" type="password" required minLength={mode === 'sign-in' ? undefined : 8} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} />
              {mode !== 'sign-in' && <span className="muted small">At least 8 characters</span>}</div>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button" disabled={busy}>{busy ? 'One moment…' : button}</button>
          {mode === 'join' && <p>Already have an account? <Link to="/sign-in" state={state}>Sign in</Link></p>}
          {mode === 'sign-in' && <><p>New here? <Link to="/join" state={state}>Create an account</Link></p><p><Link to="/forgot">Forgot your password?</Link></p></>}
        </form>
      )}
    </div>
  );
}

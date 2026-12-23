import { useRef, useState } from 'react';
import { ArrowRightIcon, LockIcon, PersonIcon } from '@primer/octicons-react';
import { authenticate } from '../lib/auth.js';
import Field from './Field.jsx';
import PurlwayLogo from './PurlwayLogo.jsx';

export default function AuthScreen({ notice, onSignedIn }) {
  const [registering, setRegistering] = useState(false);
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);
  const title = useRef(null);

  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const username = String(values.get('username') || '').trim();
    const password = String(values.get('password') || '');
    if (new TextEncoder().encode(password).length > 72) {
      setError('Password exceeds 72 bytes. Try fewer characters.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onSignedIn(await authenticate(registering ? 'register' : 'login', username, password));
    } catch (err) {
      setBusy(false);
      setError(err.message);
    }
  };

  const changeMode = () => {
    setError('');
    setRegistering(value => !value);
    requestAnimationFrame(() => title.current?.focus());
  };

  return (
    <main className="auth-page">
      <div className="poster">
        <img src="/dusk.svg" alt="" className="poster-art" />
        <h1 className="wordmark">
          <span className="brand-badge"><PurlwayLogo size={30} /></span>
          Purlway
        </h1>
        <p className="poster-line">Team chat,<br /><em>in flow.</em></p>
      </div>
      <section className="auth-panel" aria-labelledby="auth-title">
        <form className="auth-form" onSubmit={submit} aria-busy={busy}>
          <header>
            <h2 id="auth-title" ref={title} tabIndex={-1}>{registering ? 'Create an account' : 'Welcome back'}</h2>
            <p>{registering ? 'Choose a username your team will recognize.' : 'Sign in to pick up the conversation.'}</p>
          </header>
          <Field
            label="Username" icon={PersonIcon} placeholder={registering ? 'Choose a username' : 'Enter your username'}
            name="username" autoComplete="username" required minLength={3} maxLength={20}
            pattern={registering ? '[A-Za-z0-9_]{3,20}' : undefined}
            hint={registering ? '3–20 letters, numbers or underscores' : undefined}
            readOnly={busy}
          />
          <Field
            key={registering ? 'new' : 'current'}
            label="Password" icon={LockIcon} placeholder={registering ? 'At least 6 characters' : 'Enter your password'}
            name="password" autoComplete={registering ? 'new-password' : 'current-password'}
            secret required minLength={6} readOnly={busy}
          />
          {error && <p className="alert" role="alert">{error}</p>}
          <button type="submit" className="btn primary form-action" disabled={busy}>
            {busy ? (registering ? 'Creating account…' : 'Signing in…') : (registering ? 'Create account' : 'Sign in')}
            {busy ? <span className="spinner" /> : <ArrowRightIcon size={18} />}
          </button>
          <p className="auth-switch">
            {registering ? 'Already have an account?' : 'New to Purlway?'}{' '}
            <button className="link-btn" type="button" onClick={changeMode} disabled={busy}>
              {registering ? 'Sign in' : 'Register'}
            </button>
          </p>
        </form>
      </section>
    </main>
  );
}

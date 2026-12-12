import { useEffect, useState } from 'react';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const TOKEN_KEY = 'welcome-app-token';

async function apiRequest(path, options = {}) {
  const { token, ...fetchOptions } = options;
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...fetchOptions.headers,
      },
    });
  } catch {
    throw new Error('Could not reach the server. Please try again in a moment.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong. Please try again.');
  }
  return data;
}

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <span /><span /><span /><span />
    </span>
  );
}

function Brand({ mobile = false }) {
  return (
    <div className={mobile ? 'mobile-brand brand' : 'brand'} aria-label="hello">
      <BrandMark />
      <span>hello<span className="brand-period">.</span></span>
    </div>
  );
}

function IntroPanel() {
  return (
    <section className="intro" aria-label="Welcome app">
      <Brand />
      <div className="intro-copy">
        <span className="eyebrow"><span className="eyebrow-dot" /> YOUR SPACE, READY WHEN YOU ARE</span>
        <h1>Good things<br />start with <span>hello.</span></h1>
        <p>Sign in to pick up right where you left off.</p>
      </div>
      <div className="intro-bottom">
        <span className="orbit orbit-one" />
        <span className="orbit orbit-two" />
        <div className="note-card">
          <span className="note-icon" aria-hidden="true">✦</span>
          <div><strong>A little space for you.</strong><span>Your account, all in one place.</span></div>
          <span className="note-arrow" aria-hidden="true">↗</span>
        </div>
        <p className="copyright">© 2026 hello. Made for a fresh start.</p>
      </div>
    </section>
  );
}

function AuthCard({ mode, setMode, onAuthenticated }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const registering = mode === 'register';

  function toggleMode() {
    setMessage('');
    setMode(registering ? 'login' : 'register');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    const submittedMode = mode;
    const formData = new FormData(form);
    const body = {
      email: String(formData.get('email') || '').trim(),
      password: String(formData.get('password') || ''),
    };
    if (submittedMode === 'register') {
      body.name = String(formData.get('name') || '').trim();
    }

    setBusy(true);
    setMessage('');
    try {
      const data = await apiRequest(`/api/auth/${submittedMode}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      sessionStorage.setItem(TOKEN_KEY, data.token);
      form.reset();
      onAuthenticated(data.user);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-card" aria-labelledby="form-title">
      <div className="card-heading">
        <span className="heading-kicker">{registering ? 'A FRESH START' : 'WELCOME BACK'}</span>
        <h2 id="form-title">{registering ? 'Create account' : 'Sign in'}</h2>
        <p>{registering ? 'Create your account in just a few details.' : 'Enter your details to access your account.'}</p>
      </div>

      <form onSubmit={handleSubmit}>
        {registering && (
          <label className="field">
            <span>Your name</span>
            <input name="name" type="text" autoComplete="name" maxLength="80" placeholder="Jamie Parker" required />
          </label>
        )}
        <label className="field">
          <span>Email address</span>
          <input name="email" type="email" autoComplete="email" maxLength="254" placeholder="you@example.com" required />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            name="password"
            type="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            minLength="12"
            maxLength="72"
            placeholder={registering ? 'Choose a secure password' : 'At least 12 characters'}
            required
          />
        </label>

        {message && <p className="message" role="alert">{message}</p>}
        <button className="primary-button" type="submit" disabled={busy}>
          <span>{busy ? (registering ? 'Creating account…' : 'Signing in…') : (registering ? 'Create account' : 'Sign in')}</span>
          <span className="button-arrow" aria-hidden="true">→</span>
        </button>
      </form>

      <p className="switch-copy">
        <span>{registering ? 'Already have an account?' : 'New around here?'}</span>{' '}
        <button className="text-button" type="button" onClick={toggleMode} disabled={busy}>
          {registering ? 'Sign in' : 'Create an account'}
        </button>
      </p>
      <div className="card-foot"><span className="lock-icon" aria-hidden="true">◈</span> Your information is kept private and secure</div>
    </section>
  );
}

function WelcomeCard({ user, onSignOut }) {
  const displayName = user.name?.trim() || user.email.split('@')[0];
  const firstName = displayName.split(/\s+/)[0] || 'friend';

  return (
    <section className="welcome-card" aria-labelledby="welcome-title">
      <span className="welcome-spark" aria-hidden="true">✦</span>
      <span className="heading-kicker">YOU’RE ALL SET</span>
      <h2 id="welcome-title">Welcome, <span>{firstName}</span>.</h2>
      <p>You’re signed in and ready to go. Make yourself at home.</p>
      <div className="account-row">
        <span className="account-avatar">{firstName[0].toUpperCase()}</span>
        <span><strong>{displayName}</strong><small>{user.email}</small></span>
        <span className="online-dot" aria-label="Online" />
      </div>
      <button className="secondary-button" type="button" onClick={onSignOut}>
        Sign out <span aria-hidden="true">↗</span>
      </button>
    </section>
  );
}

export default function App() {
  const [mode, setMode] = useState('login');
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    const token = sessionStorage.getItem(TOKEN_KEY);

    async function restoreSession() {
      if (!token) {
        if (active) setCheckingSession(false);
        return;
      }
      try {
        const data = await apiRequest('/api/auth/me', { token });
        if (active) setUser(data.user);
      } catch {
        sessionStorage.removeItem(TOKEN_KEY);
      } finally {
        if (active) setCheckingSession(false);
      }
    }

    restoreSession();
    return () => { active = false; };
  }, []);

  function signOut() {
    sessionStorage.removeItem(TOKEN_KEY);
    setMode('login');
    setUser(null);
  }

  return (
    <main className="page-shell">
      <IntroPanel />
      <section className="form-side">
        <Brand mobile />
        {checkingSession ? (
          <div className="app-loading" role="status" aria-label="Loading your account"><span /></div>
        ) : user ? (
          <WelcomeCard user={user} onSignOut={signOut} />
        ) : (
          <AuthCard mode={mode} setMode={setMode} onAuthenticated={setUser} />
        )}
        <p className="mobile-copyright">© 2026 hello. Made for a fresh start.</p>
      </section>
    </main>
  );
}

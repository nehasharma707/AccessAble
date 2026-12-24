import { useEffect, useState } from 'react';
import FacilityModule from './components/FacilityModule.jsx';
import AdminModule from './components/AdminModule.jsx';
import './facility.css';

const API = import.meta.env.VITE_API_BASE_URL || '/api';
const preferences = [
  ['wheelchair', 'Wheelchair user'], ['limited-mobility', 'Limited mobility'],
  ['elderly', 'Older adult'], ['caregiver', 'Caregiver'], ['other', 'Other'],
];
const accessNeeds = [
  ['step-free-access', 'Step-free access'], ['ramp', 'Ramp'], ['elevator', 'Elevator'],
  ['accessible-toilet', 'Accessible toilet'], ['accessible-parking', 'Accessible parking'],
  ['wide-entrance', 'Wide entrance'], ['seating', 'Seating'], ['tactile-paving', 'Tactile paving'],
  ['braille-signage', 'Braille signage'], ['hearing-loop', 'Hearing loop'], ['staff-assistance', 'Staff assistance'],
];

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}), ...options.headers },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Request failed. Please try again.');
  return data;
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('accessable-token'));
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState('signup');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [view, setView] = useState('facilities');

  useEffect(() => {
    if (!token) return;
    request('/users/me', { token }).then(({ user: profile }) => setUser(profile)).catch((err) => {
      sessionStorage.removeItem('accessable-token'); setToken(null); setError(err.message);
    });
  }, [token]);

  async function submitAuth(event) {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    setBusy(true); setError(''); setNotice('');
    try {
      const { token: nextToken, user: profile } = await request(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(payload) });
      sessionStorage.setItem('accessable-token', nextToken); setToken(nextToken); setUser(profile);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function saveProfile(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const mobilityPreferences = preferences.map(([value]) => value).filter((value) => form.has(value));
    const selectedAccessNeeds = accessNeeds.map(([value]) => value).filter((value) => form.has(`need-${value}`));
    setBusy(true); setError(''); setNotice('');
    try {
      const { user: updated } = await request('/users/me', { method: 'PATCH', token,
        body: JSON.stringify({ name: form.get('name'), mobilityPreferences, accessNeeds: selectedAccessNeeds }) });
      setUser(updated); setNotice('Your profile has been saved.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function logout() {
    sessionStorage.removeItem('accessable-token'); setToken(null); setUser(null); setNotice(''); setError(''); setView('facilities');
  }

  return (
    <main className="auth-shell">
      <header className="app-topbar">
        <button type="button" className="brand-row brand-button" onClick={() => setView('facilities')} aria-label="AccessAble home">
          <span className="brand-mark" aria-hidden="true">A</span><span>AccessAble</span>
        </button>
        <nav className="app-nav" aria-label="Main navigation">
          <button type="button" className={view === 'facilities' ? 'current' : ''} aria-current={view === 'facilities' ? 'page' : undefined} onClick={() => setView('facilities')}>Explore</button>
          <button type="button" className={view === 'account' ? 'current' : ''} aria-current={view === 'account' ? 'page' : undefined} onClick={() => { setView('account'); setError(''); }}>
            {user ? 'My profile' : 'Sign in'}
          </button>
          {user?.role === 'admin' && <button type="button" className={view === 'admin' ? 'current' : ''} aria-current={view === 'admin' ? 'page' : undefined} onClick={() => setView('admin')}>Admin</button>}
        </nav>
      </header>
      {view === 'facilities' ? <FacilityModule token={token} user={user} onRequireSignIn={() => { setMode('signup'); setView('account'); }} /> : view === 'admin' && user?.role === 'admin' ? <AdminModule token={token} /> : <><section className="auth-card" aria-labelledby="page-title">
        <p className="eyebrow">ACCESSIBILITY, WITH YOU IN MIND</p>
        <h1 id="page-title">{user ? 'Your profile' : mode === 'signup' ? 'Create your account' : 'Welcome back'}</h1>
        <p className="subheading">{user ? 'Tell us what helps make a place work for you.' : 'Find places and routes that better fit your needs.'}</p>
        {error && <p className="message error" role="alert">{error}</p>}
        {notice && <p className="message success" role="status">{notice}</p>}
        {user ? (
          <form onSubmit={saveProfile} className="form-stack">
            <label htmlFor="profile-name">Your name</label>
            <input id="profile-name" name="name" autoComplete="name" defaultValue={user.name} required minLength="2" maxLength="80" />
            <label htmlFor="profile-email">Email address</label><input id="profile-email" value={user.email} readOnly />
            <fieldset><legend>Accessibility preferences</legend>
              {preferences.map(([value, label]) => <label className="check-row" key={value}>
                <input type="checkbox" name={value} defaultChecked={user.mobilityPreferences?.includes(value)} />{label}
              </label>)}
            </fieldset>
            <fieldset><legend>Features you need at a facility</legend>
              <p className="field-hint">These stay private to your account and help prioritize matching facilities in Explore.</p>
              {accessNeeds.map(([value, label]) => <label className="check-row" key={value}>
                <input type="checkbox" name={`need-${value}`} defaultChecked={user.accessNeeds?.includes(value)} />{label}
              </label>)}
            </fieldset>
            <button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
            <button className="text-button" type="button" onClick={logout}>Sign out</button>
          </form>
        ) : (
          <>
            <div className="mode-tabs" role="tablist" aria-label="Account options">
              <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setError(''); }}>Create account</button>
              <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); }}>Sign in</button>
            </div>
            <form onSubmit={submitAuth} className="form-stack">
              {mode === 'signup' && <><label htmlFor="name">Full name</label><input id="name" name="name" autoComplete="name" placeholder="Your name" required minLength="2" maxLength="80" />
                <p className="field-hint">You can add accessibility preferences to your profile after creating your account.</p></>}
              <label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength="254" />
              <label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder={mode === 'signup' ? 'At least 10 characters' : 'Your password'} required minLength={mode === 'signup' ? 10 : 1} maxLength="72" />
              {mode === 'signup' && <p className="field-hint">Use at least 10 characters.</p>}
              <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
            </form>
          </>
        )}
      </section>
      <p className="footer-note">Your accessibility preferences are private and can be updated anytime.</p>
      </>}
    </main>
  );
}

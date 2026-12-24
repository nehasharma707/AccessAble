import { useCallback, useEffect, useState } from 'react';
import FacilityMap from './FacilityMap.jsx';
import FacilityReviews from './FacilityReviews.jsx';
import { io } from 'socket.io-client';

const API = import.meta.env.VITE_API_BASE_URL || '/api';
const categories = [
  ['accommodation', 'Accommodation'], ['food-and-drink', 'Food and drink'], ['healthcare', 'Healthcare'],
  ['shopping', 'Shopping'], ['transport', 'Transport'], ['public-space', 'Public space'],
  ['entertainment', 'Entertainment'], ['education', 'Education'], ['other', 'Other'],
];
const features = [
  ['step-free-access', 'Step-free access'], ['ramp', 'Ramp'], ['elevator', 'Elevator'],
  ['accessible-toilet', 'Accessible toilet'], ['accessible-parking', 'Accessible parking'],
  ['wide-entrance', 'Wide entrance'], ['seating', 'Seating'], ['tactile-paving', 'Tactile paving'],
  ['braille-signage', 'Braille signage'], ['hearing-loop', 'Hearing loop'], ['staff-assistance', 'Staff assistance'],
];

async function api(path, { token, ...options } = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  if (response.status === 204) return null;
  const body = await response.json();
  if (!response.ok) throw new Error([body.message, ...(body.errors || [])].filter(Boolean).join(' '));
  return body;
}

function FacilityForm({ facility, token, onCancel, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const coordinates = facility?.location?.coordinates || [];

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    const data = new FormData(event.currentTarget);
    const payload = {
      name: data.get('name'), category: data.get('category'), description: data.get('description'),
      address: { street: data.get('street'), city: data.get('city'), region: data.get('region'), postalCode: data.get('postalCode'), country: data.get('country') },
      latitude: data.get('latitude'), longitude: data.get('longitude'),
      accessibilityFeatures: features.map(([value]) => value).filter((value) => data.has(`feature-${value}`)),
    };
    try {
      const result = await api(facility ? `/facilities/${facility._id}` : '/facilities', {
        token, method: facility ? 'PATCH' : 'POST', body: JSON.stringify(payload),
      });
      onSaved(result.facility, facility ? 'Facility details updated.' : 'Facility registered successfully.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <section className="facility-form-card" aria-labelledby="facility-form-title">
    <div className="facility-form-heading"><div><p className="facility-kicker">FACILITY DETAILS</p><h3 id="facility-form-title">{facility ? 'Edit facility' : 'Register a facility'}</h3></div>
      <button type="button" className="quiet-button" onClick={onCancel}>Cancel</button></div>
    {error && <p className="facility-alert" role="alert">{error}</p>}
    <form className="facility-form" onSubmit={submit}>
      <div className="facility-field"><label htmlFor="facility-name">Facility name</label><input id="facility-name" name="name" required minLength="2" maxLength="120" defaultValue={facility?.name || ''} autoFocus /></div>
      <div className="facility-field"><label htmlFor="facility-category">Category</label><select id="facility-category" name="category" required defaultValue={facility?.category || ''}><option value="" disabled>Select a category</option>{categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      <div className="facility-field full"><label htmlFor="facility-description">Description</label><textarea id="facility-description" name="description" rows="4" required minLength="10" maxLength="2000" defaultValue={facility?.description || ''} aria-describedby="description-hint" /><span id="description-hint" className="facility-hint">Describe what visitors can expect and any access details.</span></div>
      <div className="facility-field full"><h4 className="facility-group-title">Address</h4></div>
      <div className="facility-field full"><label htmlFor="facility-street">Street address</label><input id="facility-street" name="street" required maxLength="160" defaultValue={facility?.address?.street || ''} autoComplete="street-address" /></div>
      <div className="facility-field"><label htmlFor="facility-city">City / town</label><input id="facility-city" name="city" required maxLength="100" defaultValue={facility?.address?.city || ''} autoComplete="address-level2" /></div>
      <div className="facility-field"><label htmlFor="facility-region">State / region <span className="optional-label">(optional)</span></label><input id="facility-region" name="region" maxLength="100" defaultValue={facility?.address?.region || ''} autoComplete="address-level1" /></div>
      <div className="facility-field"><label htmlFor="facility-postal">Postal code <span className="optional-label">(optional)</span></label><input id="facility-postal" name="postalCode" maxLength="24" defaultValue={facility?.address?.postalCode || ''} autoComplete="postal-code" /></div>
      <div className="facility-field"><label htmlFor="facility-country">Country</label><input id="facility-country" name="country" required maxLength="100" defaultValue={facility?.address?.country || ''} autoComplete="country-name" /></div>
      <div className="facility-field full"><h4 className="facility-group-title">Map coordinates</h4><p className="facility-hint">Enter decimal degrees. Latitude ranges from −90 to 90; longitude from −180 to 180.</p></div>
      <div className="facility-field"><label htmlFor="facility-latitude">Latitude</label><input id="facility-latitude" name="latitude" type="number" min="-90" max="90" step="any" required defaultValue={coordinates[1] ?? ''} /></div>
      <div className="facility-field"><label htmlFor="facility-longitude">Longitude</label><input id="facility-longitude" name="longitude" type="number" min="-180" max="180" step="any" required defaultValue={coordinates[0] ?? ''} /></div>
      <fieldset className="facility-feature-set full"><legend>Accessibility features</legend><div className="facility-feature-grid">
        {features.map(([value, label]) => <label key={value} className="facility-check"><input type="checkbox" name={`feature-${value}`} defaultChecked={facility?.accessibilityFeatures?.includes(value)} />{label}</label>)}
      </div></fieldset>
      <div className="facility-form-actions full"><button className="facility-primary" disabled={busy}>{busy ? 'Saving…' : facility ? 'Save changes' : 'Register facility'}</button><button type="button" className="quiet-button" onClick={onCancel} disabled={busy}>Cancel</button></div>
    </form>
  </section>;
}

function FacilityCard({ facility, onView, onEdit, onDelete, ownerView, isSaved, onToggleSaved }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    setDeleting(true); setError('');
    try { await onDelete(facility); }
    catch (err) { setError(err.message); setConfirming(false); }
    finally { setDeleting(false); }
  }
  return <article className="facility-card">
    <div className="facility-card-top"><span className="facility-category">{categories.find(([value]) => value === facility.category)?.[1] || facility.category}</span>
      {facility._accessMatchCount > 0 && <span className="facility-match-badge">Matches {facility._accessMatchCount} of your needs</span>}
      {ownerView && <span className="facility-owner-label">Your listing</span>}</div>
    <h3>{facility.name}</h3>
    <p className="facility-address">{[facility.address.street, facility.address.city, facility.address.region, facility.address.country].filter(Boolean).join(', ')}</p>
    <p className="facility-description">{facility.description}</p>
    {facility.accessibilityFeatures?.length > 0 && <ul className="facility-tags" aria-label="Accessibility features">{facility.accessibilityFeatures.slice(0, 4).map((feature) => <li key={feature}>{features.find(([value]) => value === feature)?.[1] || feature}</li>)}{facility.accessibilityFeatures.length > 4 && <li>+{facility.accessibilityFeatures.length - 4} more</li>}</ul>}
    {error && <p className="facility-alert" role="alert">{error}</p>}
    {confirming ? <div className="facility-confirm" role="group" aria-label={`Confirm removal of ${facility.name}`}><span>Remove this facility?</span><button type="button" className="danger-button" onClick={remove} disabled={deleting}>{deleting ? 'Removing…' : 'Yes, remove'}</button><button type="button" className="quiet-button" onClick={() => setConfirming(false)} disabled={deleting}>Keep it</button></div> :
      <div className="facility-card-actions"><button type="button" className="quiet-button" onClick={() => onView(facility._id)}>View details</button>{onToggleSaved && <button type="button" className="quiet-button" aria-pressed={isSaved} onClick={() => onToggleSaved(facility)}>{isSaved ? 'Saved place' : 'Save place'}</button>}{ownerView && <><button type="button" className="quiet-button" onClick={() => onEdit(facility)}>Edit</button><button type="button" className="danger-link" onClick={() => setConfirming(true)}>Remove</button></>}</div>}
  </article>;
}

export default function FacilityModule({ token, user, onRequireSignIn }) {
  const [manage, setManage] = useState(false);
  const [showFavorites, setShowFavorites] = useState(false);
  const [presentation, setPresentation] = useState('map');
  const [prioritizeMatches, setPrioritizeMatches] = useState(false);
  const [items, setItems] = useState([]);
  const [myFacilities, setMyFacilities] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mineLoading, setMineLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [feature, setFeature] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [editor, setEditor] = useState(null);
  const [detail, setDetail] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '9' });
      if (query) params.set('q', query);
      if (category) params.set('category', category);
      if (feature) params.set('feature', feature);
      const result = await api(`/facilities?${params}`);
      setItems(result.items); setPages(Math.max(1, result.pages));
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [page, query, category, feature]);

  const loadMine = useCallback(async () => {
    if (!token) { setMyFacilities([]); return; }
    setMineLoading(true);
    try { setMyFacilities((await api('/facilities/mine', { token })).items); }
    catch (err) { setError(err.message); }
    finally { setMineLoading(false); }
  }, [token]);

  const loadFavorites = useCallback(async () => {
    if (!token) { setFavorites([]); return; }
    setFavoritesLoading(true);
    try { setFavorites((await api('/users/me/favorites', { token })).items); }
    catch (err) { setError(err.message); }
    finally { setFavoritesLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadMine(); }, [loadMine]);
  useEffect(() => { loadFavorites(); }, [loadFavorites]);
  useEffect(() => {
    const socket = io(API.replace(/\/api\/?$/, ''), { transports: ['websocket', 'polling'] });
    const notifyChanged = () => window.dispatchEvent(new Event('accessable:facility-change'));
    socket.on('facilities:changed', notifyChanged);
    return () => { socket.off('facilities:changed', notifyChanged); socket.disconnect(); };
  }, []);
  useEffect(() => {
    const refreshFacilities = () => { void load(); if (token) { void loadMine(); void loadFavorites(); } };
    window.addEventListener('accessable:facility-change', refreshFacilities);
    return () => window.removeEventListener('accessable:facility-change', refreshFacilities);
  }, [load, loadMine, loadFavorites, token]);

  async function toggleFavorite(facility) {
    const wasSaved = favorites.some((entry) => entry._id === facility._id);
    try {
      await api(`/users/me/favorites/${facility._id}`, { token, method: wasSaved ? 'DELETE' : 'POST' });
      await loadFavorites();
      setNotice(wasSaved ? `${facility.name} removed from saved places.` : `${facility.name} saved to your places.`);
    } catch (err) { setError(err.message); }
  }

  async function viewFacility(id) {
    setDetail({ loading: true });
    try {
      const facility = (await api(`/facilities/${id}`)).facility;
      const [longitude, latitude] = facility.location.coordinates;
      const params = new URLSearchParams({ lat: String(latitude), lng: String(longitude), exclude: facility._id });
      try {
        const nearby = await api(`/facilities/nearby?${params}`);
        setDetail({ ...facility, nearby: nearby.items });
      } catch (error) { setDetail({ ...facility, nearby: [], nearbyError: error.message }); }
    }
    catch (err) { setDetail({ error: err.message }); }
  }

  async function removeFacility(facility) {
    await api(`/facilities/${facility._id}`, { token, method: 'DELETE' });
    setNotice(`${facility.name} was removed.`); await Promise.all([load(), loadMine()]);
  }

  async function saved(facility, message) {
    setEditor(null); setNotice(message); setDetail(facility); await Promise.all([load(), loadMine()]);
  }

  function applyFilters(event) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    setPage(1); setQuery(String(data.get('q') || '').trim()); setCategory(String(data.get('category') || '')); setFeature(String(data.get('feature') || ''));
  }

  const selectedNeeds = user?.accessNeeds || [];
  const scoredItems = items.map((facility) => ({
    ...facility,
    _accessMatchCount: selectedNeeds.filter((need) => facility.accessibilityFeatures?.includes(need)).length,
  }));
  const exploreItems = prioritizeMatches && selectedNeeds.length
    ? [...scoredItems].sort((first, second) => second._accessMatchCount - first._accessMatchCount)
    : scoredItems;
  const favoriteIds = new Set(favorites.map((facility) => facility._id));
  const displayed = manage ? myFacilities : showFavorites ? favorites : exploreItems;
  function showManage() { setManage(true); setShowFavorites(false); setPresentation('list'); setEditor(null); setNotice(''); }
  function showExplore() { setManage(false); setShowFavorites(false); setEditor(null); setNotice(''); }
  function showSavedPlaces() { setManage(false); setShowFavorites(true); setEditor(null); setNotice(''); }
  return <section className="facility-module" aria-labelledby="facilities-title">
    <div className="facility-page-heading"><div><p className="facility-kicker">ACCESSIBLE PLACES, EASIER TO FIND</p><h1 id="facilities-title">Explore facilities</h1><p className="facility-page-subtitle">Browse places and the access features visitors have shared.</p></div>
      {token ? <button className="facility-primary heading-action" onClick={showManage}>Manage my facilities</button> : <button className="facility-primary heading-action" onClick={onRequireSignIn}>Register a facility</button>}</div>
    {notice && <p className="facility-success" role="status">{notice}</p>}
    {error && <p className="facility-alert" role="alert">{error}</p>}
    <div className="facility-toolbar">
      <div className="facility-view-tabs" role="group" aria-label="Facility view">
        <button type="button" className={!manage && !showFavorites ? 'selected' : ''} aria-pressed={!manage && !showFavorites} onClick={showExplore}>Explore</button>
        {token && <button type="button" className={showFavorites ? 'selected' : ''} aria-pressed={showFavorites} onClick={showSavedPlaces}>Saved places <span className="facility-count">{favorites.length}</span></button>}
        {token && <button type="button" className={manage ? 'selected' : ''} aria-pressed={manage} onClick={showManage}>My facilities <span className="facility-count">{myFacilities.length}</span></button>}
      </div>
      <div className="facility-toolbar-row">{!manage && !showFavorites && <form className="facility-filters" onSubmit={applyFilters}>
        <label className="visually-hidden" htmlFor="facility-search">Search facilities by name, description, or location</label>
        <input id="facility-search" name="q" type="search" defaultValue={query} placeholder="Search name or location" />
        <label className="visually-hidden" htmlFor="facility-filter-category">Filter by category</label>
        <select id="facility-filter-category" name="category" defaultValue={category}><option value="">All categories</option>{categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <label className="visually-hidden" htmlFor="facility-filter-feature">Filter by access feature</label>
        <select id="facility-filter-feature" name="feature" defaultValue={feature}><option value="">Any access feature</option>{features.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <button type="submit" className="facility-filter-button">Search</button>
      </form>}
      {!manage && <div className="facility-presentation" role="group" aria-label="Choose map or list view">
        <button type="button" aria-pressed={presentation === 'map'} className={presentation === 'map' ? 'selected' : ''} onClick={() => setPresentation('map')}><span aria-hidden="true">⌖</span> Map</button>
        <button type="button" aria-pressed={presentation === 'list'} className={presentation === 'list' ? 'selected' : ''} onClick={() => setPresentation('list')}><span aria-hidden="true">☷</span> List</button>
      </div>}</div>
      {!manage && !showFavorites && selectedNeeds.length > 0 && <label className="match-priority-toggle"><input type="checkbox" checked={prioritizeMatches} onChange={(event) => setPrioritizeMatches(event.target.checked)} /> Prioritize places matching my access needs</label>}
    </div>

    {manage && token && <div className="facility-manage-heading"><div><h2>Your facility listings</h2><p>Only you can edit or remove facilities you registered.</p></div><button className="facility-primary" onClick={() => { setEditor({}); setNotice(''); }}>+ Register a facility</button></div>}
    {editor && token && <FacilityForm key={editor._id || 'new-facility'} facility={editor._id ? editor : null} token={token} onCancel={() => setEditor(null)} onSaved={saved} />}

    {detail && <section className="facility-detail" aria-labelledby="facility-detail-title" aria-live="polite">
      {detail.loading ? <p role="status">Loading facility details…</p> : detail.error ? <p className="facility-alert" role="alert">{detail.error}</p> : <>
        <div className="facility-detail-heading"><div><p className="facility-kicker">FACILITY DETAILS</p><h2 id="facility-detail-title">{detail.name}</h2></div><button className="quiet-button" onClick={() => setDetail(null)}>Close details</button></div>
        <p>{detail.description}</p><p><strong>Address:</strong> {[detail.address.street, detail.address.city, detail.address.region, detail.address.postalCode, detail.address.country].filter(Boolean).join(', ')}</p>
        <p><strong>Coordinates:</strong> {detail.location.coordinates[1]}, {detail.location.coordinates[0]}</p>
        <div className="facility-access-summary"><h3>Reported access features</h3>{detail.accessibilityFeatures?.length ? <ul className="facility-tags">{detail.accessibilityFeatures.map((item) => <li key={item}>{features.find(([value]) => value === item)?.[1] || item}</li>)}</ul> : <p>No access features have been reported for this facility yet.</p>}{selectedNeeds.length > 0 && <p>{detail.accessibilityFeatures?.filter((item) => selectedNeeds.includes(item)).length || 0} of your saved access needs are listed. Confirm details with the venue before travelling.</p>}</div>
        <p><strong>Shared by:</strong> {detail.owner?.name || 'AccessAble community'}</p>
        <a className="facility-map-link" href={`https://www.openstreetmap.org/?mlat=${detail.location.coordinates[1]}&mlon=${detail.location.coordinates[0]}#map=17/${detail.location.coordinates[1]}/${detail.location.coordinates[0]}`} target="_blank" rel="noreferrer">View on OpenStreetMap (opens in a new tab)</a>
        <section className="facility-nearby" aria-labelledby="nearby-facilities-title">
          <h3 id="nearby-facilities-title">Nearby facilities</h3>
          {detail.nearbyError ? <p role="status">Nearby places are temporarily unavailable.</p> : !detail.nearby ? <p role="status">Finding nearby facilities...</p> : detail.nearby.length ? <ul>{detail.nearby.map((place) => <li key={place._id}><div><strong>{place.name}</strong><span>{categories.find(([value]) => value === place.category)?.[1] || place.category} · {place.distanceKm < 1 ? `${Math.round(place.distanceKm * 1000)} m` : `${place.distanceKm.toFixed(1)} km`}</span>{place.accessibilityFeatures?.length > 0 && <small>{place.accessibilityFeatures.slice(0, 3).map((item) => features.find(([value]) => value === item)?.[1] || item).join(' · ')}</small>}</div><button type="button" className="quiet-button" onClick={() => viewFacility(place._id)}>View details</button></li>)}</ul> : <p>No other facilities were found within 20 km.</p>}
        </section>
        <FacilityReviews facilityId={detail._id} token={token} onRequireSignIn={onRequireSignIn} />
      </>}
    </section>}

    <div id="facility-results" aria-busy={manage ? mineLoading : showFavorites ? favoritesLoading : loading}>
      {manage && mineLoading ? <p className="facility-loading" role="status">Loading your facilities...</p>
        : showFavorites && favoritesLoading ? <p className="facility-loading" role="status">Loading saved places...</p>
          : !manage && !showFavorites && loading ? <p className="facility-loading" role="status">Loading facilities...</p>
            : error ? <div className="facility-error-state"><p className="facility-alert" role="alert">{error}</p><button className="facility-primary" onClick={manage ? loadMine : showFavorites ? loadFavorites : load}>Try again</button></div>
              : !manage && presentation === 'map' ? <FacilityMap facilities={showFavorites ? favorites : exploreItems} favoriteIds={favoriteIds} onToggleSaved={token ? toggleFavorite : null} onViewFacility={viewFacility} />
                : displayed.length ? <div className="facility-grid">{displayed.map((facility) => <FacilityCard key={facility._id} facility={facility} isSaved={favoriteIds.has(facility._id)} onToggleSaved={token ? toggleFavorite : null} ownerView={manage} onView={viewFacility} onEdit={(entry) => { setEditor(entry); setNotice(''); }} onDelete={removeFacility} />)}</div>
                  : <div className="facility-empty"><span aria-hidden="true">{'\u2606'}</span><h2>{manage ? 'No facilities registered yet' : showFavorites ? 'No saved places yet' : 'No facilities found'}</h2><p>{manage ? 'Add the first facility listing for your account.' : showFavorites ? 'Save places from Explore to keep a personal shortlist.' : 'Try another search or category, or check back as the directory grows.'}</p>{manage && <button className="facility-primary" onClick={() => setEditor({})}>Register a facility</button>}</div>}
    </div>
    {!manage && !showFavorites && !loading && pages > 1 && <nav className="facility-pagination" aria-label="Facility result pages"><button disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page {page} of {pages}</span><button disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>Next</button></nav>}
    {!user && !token && <p className="facility-signin-note">Have a place to share? <button className="inline-action" onClick={onRequireSignIn}>Sign in or create an account to register it.</button></p>}
  </section>;
}

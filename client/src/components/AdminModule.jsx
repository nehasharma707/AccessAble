import { useCallback, useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_BASE_URL || '/api';

async function request(path, token, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options.headers },
  });
  if (response.status === 204) return null;
  const body = await response.json();
  if (!response.ok) throw new Error(body.message || 'Admin request failed. Please try again.');
  return body;
}

export default function AdminModule({ token }) {
  const [tab, setTab] = useState('overview');
  const [summary, setSummary] = useState(null);
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (tab === 'overview') {
        setSummary(await request('/admin/summary', token));
      } else {
        const params = new URLSearchParams({ page: String(page), limit: '20' });
        if (tab === 'facilities' && appliedQuery) params.set('q', appliedQuery);
        const result = await request(`/admin/${tab}?${params}`, token);
        setItems(result.items); setPages(Math.max(1, result.pages));
      }
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [tab, token, page, appliedQuery]);

  useEffect(() => { load(); }, [load]);

  async function remove() {
    if (!confirm) return;
    setLoading(true); setError(''); setNotice('');
    try {
      await request(`/admin/${confirm.kind}/${confirm.id}`, token, { method: 'DELETE' });
      setNotice(confirm.kind === 'facilities' ? 'Facility and its reviews removed.' : 'Review removed.');
      setConfirm(null); await load();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  function submitSearch(event) {
    event.preventDefault(); setPage(1); setAppliedQuery(query.trim());
  }

  return <section className="admin-module" aria-labelledby="admin-title">
    <div className="facility-page-heading"><div><p className="facility-kicker">ACCESSABLE OPERATIONS</p><h1 id="admin-title">Admin tools</h1><p className="facility-page-subtitle">Review facility listings and community feedback.</p></div><span className="admin-role-badge">Administrator</span></div>
    <div className="facility-view-tabs" role="group" aria-label="Admin sections">
      {['overview', 'facilities', 'reviews'].map((value) => <button type="button" key={value} className={tab === value ? 'selected' : ''} aria-pressed={tab === value} onClick={() => { setTab(value); setPage(1); setConfirm(null); setNotice(''); }}>{value[0].toUpperCase() + value.slice(1)}</button>)}
    </div>
    {error && <p className="facility-alert" role="alert">{error}</p>}
    {notice && <p className="facility-success" role="status">{notice}</p>}
    {confirm && <div className="admin-confirm" role="group" aria-label="Confirm moderation action"><p>Remove {confirm.label}? This action cannot be undone.</p>
      <button type="button" className="danger-button" onClick={remove} disabled={loading}>Yes, remove</button><button type="button" className="quiet-button" onClick={() => setConfirm(null)} disabled={loading}>Cancel</button>
    </div>}
    {loading ? <p className="facility-loading" role="status">Loading admin data…</p> : error ? <div className="facility-empty"><button className="facility-primary" onClick={load}>Try again</button></div> : tab === 'overview' ? summary && <div className="admin-stats">
      <article><span>Registered users</span><strong>{summary.users}</strong></article><article><span>Facilities</span><strong>{summary.facilities}</strong></article><article><span>Community reviews</span><strong>{summary.reviews}</strong></article><article><span>Average rating</span><strong>{summary.averageRating.toFixed(1)} / 5</strong></article>
    </div> : <>
      {tab === 'facilities' && <form className="admin-search" onSubmit={submitSearch}><label htmlFor="admin-facility-search">Search facilities by name or location</label><div><input id="admin-facility-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Facility name or city" /><button type="submit" className="facility-filter-button">Search</button></div></form>}
      {!items.length ? <div className="facility-empty"><h2>No {tab} to show</h2><p>There are no matching {tab} in this view.</p></div> : <div className="admin-list">
        {items.map((item) => tab === 'facilities' ? <article className="admin-row" key={item._id}>
          <div><span className="facility-category">{item.category}</span><h2>{item.name}</h2><p>{[item.address.city, item.address.country].filter(Boolean).join(', ')} · Listed by {item.owner?.name || item.owner?.email || 'Unknown account'}</p></div>
          <button type="button" className="danger-link" onClick={() => setConfirm({ kind: 'facilities', id: item._id, label: `facility “${item.name}” and its reviews` })}>Remove facility</button>
        </article> : <article className="admin-row" key={item._id}>
          <div><span className="admin-review-meta">{item.rating} / 5 stars · {item.author?.name || item.author?.email || 'Unknown account'} · {item.facility?.name || 'Facility removed'}</span><p className="admin-review-comment">{item.comment}</p><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString()}</time></div>
          <button type="button" className="danger-link" onClick={() => setConfirm({ kind: 'reviews', id: item._id, label: 'this review' })}>Remove review</button>
        </article>)}
      </div>}
      {pages > 1 && <nav className="facility-pagination" aria-label={`${tab} pages`}><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><span>Page {page} of {pages}</span><button disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Next</button></nav>}
    </>}
  </section>;
}

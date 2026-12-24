import { useCallback, useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_BASE_URL || '/api';

async function request(url, { token, ...options } = {}) {
  const response = await fetch(`${API}${url}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  if (response.status === 204) return null;
  const body = await response.json();
  if (!response.ok) throw new Error(body.message || 'Unable to load reviews. Please try again.');
  return body;
}

function Stars({ rating, label }) {
  return <span className="review-stars" role="img" aria-label={label}>{[1, 2, 3, 4, 5].map((star) => <span key={star} aria-hidden="true" className={star <= rating ? 'filled' : ''}>★</span>)}</span>;
}

export default function FacilityReviews({ facilityId, token, onRequireSignIn }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [average, setAverage] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [mine, setMine] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await request(`/facilities/${facilityId}/reviews?page=${page}&limit=5`);
      setItems(result.items); setTotal(result.total); setAverage(result.average); setPages(Math.max(1, result.pages));
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [facilityId, page]);

  const loadMine = useCallback(async () => {
    if (!token) { setMine(null); return; }
    try {
      const result = await request(`/facilities/${facilityId}/reviews/mine`, { token });
      setMine(result.review);
    } catch (err) { setError(err.message); }
  }, [facilityId, token]);

  useEffect(() => { loadReviews(); }, [loadReviews]);
  useEffect(() => { loadMine(); }, [loadMine]);
  useEffect(() => { setRating(mine?.rating || 0); setComment(mine?.comment || ''); }, [mine]);

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const form = new FormData(event.currentTarget);
    try {
      const result = await request(`/facilities/${facilityId}/reviews`, {
        token, method: 'POST', body: JSON.stringify({ rating: Number(form.get('rating')), comment }),
      });
      setMine(result.review); setNotice('Your review has been saved.'); setPage(1);
      await loadReviews();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function removeReview() {
    setBusy(true); setError(''); setNotice('');
    try {
      await request(`/facilities/${facilityId}/reviews/mine`, { token, method: 'DELETE' });
      setMine(null); setRating(0); setComment(''); setConfirmDelete(false); setNotice('Your review has been removed.');
      setPage(1); await loadReviews();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <section className="facility-reviews" aria-labelledby="reviews-title">
    <div className="reviews-heading"><div><p className="facility-kicker">COMMUNITY FEEDBACK</p><h2 id="reviews-title">Accessibility reviews</h2></div>
      <div className="reviews-summary"><Stars rating={average} label={total ? `Average rating ${average.toFixed(1)} out of 5` : 'No ratings yet'} /><span>{total ? `${average.toFixed(1)} · ${total} ${total === 1 ? 'review' : 'reviews'}` : 'No reviews yet'}</span></div>
    </div>
    {error && <p className="facility-alert" role="alert">{error}</p>}
    {notice && <p className="facility-success" role="status">{notice}</p>}

    <div className="review-list" aria-busy={loading}>
      {loading ? <p className="review-muted" role="status">Loading reviews…</p> : items.length ? items.map((review) => <article className="review-card" key={review._id}>
        <div className="review-card-heading"><strong>{review.author?.name || 'AccessAble member'}</strong><Stars rating={review.rating} label={`${review.rating} out of 5 stars`} /></div>
        <p>{review.comment}</p><time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</time>
      </article>) : <p className="review-muted">No reviews yet. Share what accessibility was like at this place.</p>}
    </div>
    {!loading && pages > 1 && <nav className="review-pagination" aria-label="Review pages"><button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page {page} of {pages}</span><button type="button" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>Next</button></nav>}

    {token ? <form className="review-form" onSubmit={submit}>
      <h3>{mine ? 'Update your review' : 'Share your experience'}</h3>
      <fieldset className="review-rating-fieldset"><legend>Your rating</legend><div className="review-rating-options">
        {[1, 2, 3, 4, 5].map((value) => <label key={value} title={`${value} ${value === 1 ? 'star' : 'stars'}`}>
          <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} required />
          <span aria-hidden="true">★</span><span className="visually-hidden">{value} {value === 1 ? 'star' : 'stars'}</span>
        </label>)}
      </div></fieldset>
      <label htmlFor={`review-comment-${facilityId}`}>Your accessibility experience</label>
      <textarea id={`review-comment-${facilityId}`} value={comment} onChange={(event) => setComment(event.target.value)} minLength="10" maxLength="1000" rows="4" required aria-describedby={`review-hint-${facilityId}`} placeholder="Share what worked well or what could be improved…" />
      <span id={`review-hint-${facilityId}`} className="facility-hint">10–1,000 characters. Please keep your feedback respectful and focused on accessibility.</span>
      <div className="review-form-actions"><button className="facility-primary" disabled={busy || !rating}>{busy ? 'Saving…' : mine ? 'Update review' : 'Post review'}</button>
        {mine && (confirmDelete ? <><span className="review-confirm-text">Remove your review?</span><button type="button" className="danger-button" onClick={removeReview} disabled={busy}>Yes, remove</button><button type="button" className="quiet-button" onClick={() => setConfirmDelete(false)} disabled={busy}>Cancel</button></> : <button type="button" className="danger-link" onClick={() => setConfirmDelete(true)}>Delete review</button>)}
      </div>
    </form> : <p className="review-signin">Sign in to leave a review. <button type="button" className="inline-action" onClick={onRequireSignIn}>Sign in or create an account</button></p>}
  </section>;
}

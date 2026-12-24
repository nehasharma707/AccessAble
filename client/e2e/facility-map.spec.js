import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const facilities = [
  {
    _id: '66b1a31234567890abcdef01', name: 'Step Free Community Library', category: 'education',
    description: 'A community library with step free entry and accessible facilities.',
    address: { street: '12 Garden Lane', city: 'Pune', region: 'Maharashtra', postalCode: '411001', country: 'India' },
    location: { type: 'Point', coordinates: [73.8567, 18.5204] },
    accessibilityFeatures: ['step-free-access', 'elevator'], owner: { name: 'Map test' },
  },
  {
    _id: '66b1a31234567890abcdef02', name: 'Riverside Accessible Cafe', category: 'food-and-drink',
    description: 'A cafe with a ramp, wide entrance, and welcoming indoor seating.',
    address: { street: '5 River Road', city: 'Pune', region: 'Maharashtra', postalCode: '411002', country: 'India' },
    location: { type: 'Point', coordinates: [73.8701, 18.5312] },
    accessibilityFeatures: ['ramp', 'wide-entrance', 'seating'], owner: { name: 'Map test' },
  },
];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/facilities?**', async (route) => {
    const url = new URL(route.request().url());
    const category = url.searchParams.get('category');
    const feature = url.searchParams.get('feature');
    const q = (url.searchParams.get('q') || '').toLowerCase();
    const results = facilities.filter((facility) => (!category || facility.category === category) &&
      (!feature || facility.accessibilityFeatures.includes(feature)) &&
      (!q || `${facility.name} ${facility.description} ${facility.address.city}`.toLowerCase().includes(q)));
    await route.fulfill({ json: { items: results, page: 1, limit: 9, total: results.length, pages: 1 } });
  });
  await page.route('**/api/facilities/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/nearby')) return route.fulfill({ json: { items: [] } });
    const id = url.pathname.split('/').pop();
    const facility = facilities.find((entry) => entry._id === id);
    await route.fulfill({ json: { facility } });
  });
  await page.route('https://*.tile.openstreetmap.org/**', (route) => route.abort());
});

test('map markers use GeoJSON coordinates and open the existing facility detail view', async ({ page }) => {
  await page.goto('/');
  const marker = page.locator('.leaflet-marker-icon[title="Step Free Community Library"]');
  await expect(marker).toBeVisible();
  const secondMarker = page.locator('.leaflet-marker-icon[title="Riverside Accessible Cafe"]');
  await expect(secondMarker).toBeVisible();
  await expect(page.locator('.leaflet-control-attribution')).toContainText('OpenStreetMap');

  const markerBounds = await marker.boundingBox();
  const secondBounds = await secondMarker.boundingBox();
  expect(markerBounds).not.toBeNull();
  expect(secondBounds).not.toBeNull();
  // GeoJSON is [longitude, latitude], so the first point is southwest of the second.
  expect(markerBounds.x).toBeLessThan(secondBounds.x);
  expect(markerBounds.y).toBeGreaterThan(secondBounds.y);

  await marker.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'View facility details' }).click();
  await expect(page.locator('#facility-detail-title')).toHaveText('Step Free Community Library');
  await expect(page.getByText('18.5204, 73.8567')).toBeVisible();
});

test('category and access filters stay in sync between map and list, and denied location degrades gracefully', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition(_success, failure) { failure({ code: 1, PERMISSION_DENIED: 1, TIMEOUT: 3 }); },
    } });
  });
  await page.goto('/');
  await expect(page.locator('.leaflet-marker-icon')).toHaveCount(2);
  await page.locator('#facility-filter-category').selectOption('food-and-drink');
  await page.locator('#facility-filter-feature').selectOption('ramp');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.locator('.leaflet-marker-icon')).toHaveCount(1);
  await expect(page.locator('.leaflet-marker-icon[title="Riverside Accessible Cafe"]')).toBeVisible();

  await page.getByRole('button', { name: /List/ }).click();
  await expect(page.getByRole('heading', { name: 'Riverside Accessible Cafe' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Step Free Community Library' })).toHaveCount(0);
  await page.getByRole('button', { name: /Map/ }).click();
  await expect(page.locator('.leaflet-marker-icon[title="Riverside Accessible Cafe"]')).toBeVisible();

  await page.getByRole('button', { name: 'Near me' }).click();
  await expect(page.getByText(/Location permission was not granted/)).toBeVisible();
  await expect(page.getByText(/If you request directions from that location, its coordinates are sent/)).toBeVisible();
});

test('signed-in users can save and remove facilities from their saved places', async ({ page }) => {
  let saved = [];
  const testUser = { id: 'saved-user', name: 'Saved Places Tester', email: 'saved@example.test', role: 'user', mobilityPreferences: [], accessNeeds: [] };
  await page.route('**/api/auth/login', (route) => route.fulfill({ json: { token: 'saved-places-test-token', user: testUser } }));
  await page.route('**/api/users/me', (route) => route.fulfill({ json: { user: testUser } }));
  await page.route('**/api/facilities/mine', (route) => route.fulfill({ json: { items: [] } }));
  await page.route('**/api/users/me/favorites**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'GET') return route.fulfill({ json: { items: saved } });
    const id = path.split('/').pop();
    if (route.request().method() === 'POST') saved = [facilities.find((facility) => facility._id === id)];
    if (route.request().method() === 'DELETE') saved = [];
    return route.fulfill({ status: 204, body: '' });
  });

  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('tab', { name: 'Sign in' }).click();
  await page.locator('#email').fill('saved@example.test');
  await page.locator('#password').fill('saved-places-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'My profile' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Explore' }).click();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  const card = page.locator('.facility-card').filter({ has: page.getByRole('heading', { name: facilities[0].name }) });
  await card.getByRole('button', { name: 'Save place' }).click();
  await expect(page.getByRole('button', { name: 'Saved places 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Saved places 1' }).click();
  await expect(page.getByRole('heading', { name: facilities[0].name })).toBeVisible();
  await page.locator('.facility-card').getByRole('button', { name: 'Saved place' }).click();
  await expect(page.getByRole('heading', { name: 'No saved places yet' })).toBeVisible();
});

test('profile access needs prioritize matching places in the directory', async ({ page }) => {
  let testUser = { id: 'needs-user', name: 'Access Needs Tester', email: 'needs@example.test', role: 'user', mobilityPreferences: [], accessNeeds: [] };
  await page.route('**/api/auth/login', (route) => route.fulfill({ json: { token: 'needs-test-token', user: testUser } }));
  await page.route('**/api/users/me', async (route) => {
    if (route.request().method() === 'PATCH') testUser = { ...testUser, ...route.request().postDataJSON() };
    return route.fulfill({ json: { user: testUser } });
  });
  await page.route('**/api/facilities/mine', (route) => route.fulfill({ json: { items: [] } }));
  await page.route('**/api/users/me/favorites', (route) => route.fulfill({ json: { items: [] } }));

  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('tab', { name: 'Sign in' }).click();
  await page.locator('#email').fill(testUser.email);
  await page.locator('#password').fill('needs-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
  await expect(page.getByRole('button', { name: 'My profile' })).toBeVisible();
  await page.locator('input[name="need-ramp"]').check();
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('status')).toContainText('Your profile has been saved.');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Explore' }).click();
  await page.getByRole('checkbox', { name: 'Prioritize places matching my access needs' }).check();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(page.locator('.facility-card').first().getByRole('heading')).toHaveText('Riverside Accessible Cafe');
  await expect(page.locator('.facility-card').first()).toContainText('Matches 1 of your needs');
});

test('no matches show an empty state and preserve access to the list view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('#facility-search').fill('no such place');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByText('No facilities match these filters.')).toBeVisible();
  const mapButton = page.getByRole('button', { name: /Map/ });
  await mapButton.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  const contentWidth = await page.locator('.facility-module').evaluate((node) => node.scrollWidth);
  expect(contentWidth).toBeLessThanOrEqual(390);
  await expect(page.getByRole('heading', { name: 'No facilities found' })).toBeVisible();
});

test('a live facility API GeoJSON coordinate appears on the map and detail view', async ({ page }) => {
  const apiBase = 'http://localhost:5000/api';
  const healthResponse = await page.request.get(`${apiBase}/health`).catch(() => null);
  test.skip(!healthResponse?.ok(), 'Start the Express API and MongoDB to run this live integration check.');
  expect((await healthResponse.json()).database).toBe('connected');
  expect(healthResponse.headers()['x-content-type-options']).toBe('nosniff');

  const suffix = randomUUID();
  const email = `map-check-${suffix}@example.com`;
  const password = `${randomUUID()}Aa9!`;
  const sessionResponse = await page.request.post(`${apiBase}/auth/signup`, { data: { name: 'Map API Check', email, password } });
  expect(sessionResponse.status()).toBe(201);
    expect(sessionResponse.headers().ratelimit).toBeTruthy();
  const { token } = await sessionResponse.json();
  const headers = { Authorization: `Bearer ${token}` };
  const name = `Map Coordinate Check ${suffix}`;
  let facilityId;
  let nearbyFacilityId;
  let socketFacilityId;
  try {
    const createResponse = await page.request.post(`${apiBase}/facilities`, {
      headers,
      data: {
        name, category: 'other', description: 'Temporary facility used to verify live map coordinates.',
        address: { street: '12 Garden Lane', city: 'Pune', region: 'Maharashtra', postalCode: '411001', country: 'India' },
        latitude: 18.5204, longitude: 73.8567, accessibilityFeatures: ['staff-assistance'],
      },
    });
    expect(createResponse.status()).toBe(201);
    const created = await createResponse.json();
    facilityId = created.facility._id;
    expect(created.facility.location.coordinates).toEqual([73.8567, 18.5204]);

    const nearbyResponse = await page.request.post(`${apiBase}/facilities`, { headers, data: {
      name: `Nearby Coordinate Check ${suffix}`, category: 'other', description: 'Nearby temporary facility for geospatial checks.',
      address: { street: '13 Garden Lane', city: 'Pune', region: 'Maharashtra', postalCode: '411002', country: 'India' },
      latitude: 18.521, longitude: 73.857, accessibilityFeatures: ['ramp'],
    } });
    expect(nearbyResponse.status()).toBe(201);
    nearbyFacilityId = (await nearbyResponse.json()).facility._id;
    const nearbyList = await page.request.get(`${apiBase}/facilities/nearby?lat=18.5204&lng=73.8567&exclude=${facilityId}`);
    expect((await nearbyList.json()).items[0]._id).toBe(nearbyFacilityId);
    expect((await page.request.post(`${apiBase}/users/me/favorites/${nearbyFacilityId}`, { headers })).status()).toBe(204);
    const favoriteList = await page.request.get(`${apiBase}/users/me/favorites`, { headers });
    expect((await favoriteList.json()).items.map((item) => item._id)).toContain(nearbyFacilityId);
    expect((await page.request.delete(`${apiBase}/users/me/favorites/${nearbyFacilityId}`, { headers })).status()).toBe(204);

    const reviewPayload = { rating: 3, comment: 'Step-free entrance was easy to use.' };
    const unauthenticatedReview = await page.request.post(`${apiBase}/facilities/${facilityId}/reviews`, { data: reviewPayload });
    expect(unauthenticatedReview.status()).toBe(401);
    const reviewResponse = await page.request.post(`${apiBase}/facilities/${facilityId}/reviews`, { headers, data: reviewPayload });
    expect(reviewResponse.status()).toBe(200);
    const updatedReview = await page.request.post(`${apiBase}/facilities/${facilityId}/reviews`, {
      headers, data: { rating: 4, comment: 'Step-free entry and accessible toilet were easy to use.' },
    });
    expect(updatedReview.status()).toBe(200);
    const reviewList = await page.request.get(`${apiBase}/facilities/${facilityId}/reviews`);
    const reviewSummary = await reviewList.json();
    expect(reviewSummary.total).toBe(1);
    expect(reviewSummary.average).toBe(4);

    await page.unroute('**/api/facilities?**');
    await page.unroute('**/api/facilities/*');
    await page.goto('/');
    await page.locator('#facility-search').fill(name);
    await page.locator('#facility-filter-category').selectOption('other');
    await page.locator('#facility-filter-feature').selectOption('staff-assistance');
    await page.getByRole('button', { name: 'Search', exact: true }).click();

    const marker = page.locator(`.leaflet-marker-icon[title="${name}"]`);
    await expect(marker).toBeVisible();
    const mapBounds = await page.locator('.facility-leaflet-map').boundingBox();
    const markerBounds = await marker.boundingBox();
    expect(Math.abs(markerBounds.x + markerBounds.width / 2 - mapBounds.x - mapBounds.width / 2)).toBeLessThan(30);

    await marker.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'View facility details' }).click();
    await expect(page.locator('#facility-detail-title')).toHaveText(name);
    await expect(page.getByText('18.5204, 73.8567')).toBeVisible();
    await expect(page.getByText('Step-free entry and accessible toilet were easy to use.')).toBeVisible();

    await page.locator('#facility-search').fill('');
    await page.locator('#facility-filter-category').selectOption('');
    await page.locator('#facility-filter-feature').selectOption('');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    const socketName = `Live Socket Check ${suffix}`;
    const socketResponse = await page.request.post(`${apiBase}/facilities`, { headers, data: {
      name: socketName, category: 'other', description: 'Temporary facility used to verify live directory updates.',
      address: { street: '14 Garden Lane', city: 'Pune', region: 'Maharashtra', postalCode: '411003', country: 'India' },
      latitude: 18.522, longitude: 73.858, accessibilityFeatures: ['seating'],
    } });
    expect(socketResponse.status()).toBe(201);
    socketFacilityId = (await socketResponse.json()).facility._id;
    await expect(page.locator(`.leaflet-marker-icon[title="${socketName}"]`)).toBeVisible({ timeout: 10_000 });
  } finally {
    if (socketFacilityId) await page.request.delete(`${apiBase}/facilities/${socketFacilityId}`, { headers });
    if (facilityId) {
      await page.request.delete(`${apiBase}/facilities/${facilityId}/reviews/mine`, { headers });
      await page.request.delete(`${apiBase}/facilities/${facilityId}`, { headers });
    }
    if (nearbyFacilityId) await page.request.delete(`${apiBase}/facilities/${nearbyFacilityId}`, { headers });
  }
});

test('administrator can review and remove a facility and review from the admin panel', async ({ page }) => {
  let facilityRemoved = false;
  let reviewRemoved = false;
  await page.route('**/api/auth/login', (route) => route.fulfill({ json: { token: 'admin-ui-test-token', user: { id: 'admin-user', name: 'Admin Tester', email: 'admin@example.test', role: 'admin', mobilityPreferences: [] } } }));
  await page.route('**/api/admin/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith('/summary')) return route.fulfill({ json: { users: 12, facilities: 3, reviews: 8, averageRating: 4.25 } });
    if (path.endsWith('/facilities') && route.request().method() === 'GET') {
      const items = facilityRemoved ? [] : [{ _id: 'admin-facility', name: 'Admin Test Cafe', category: 'food-and-drink', address: { city: 'Pune', country: 'India' }, owner: { name: 'Facility Owner' } }];
      return route.fulfill({ json: { items, total: items.length, page: 1, pages: 1 } });
    }
    if (path.endsWith('/reviews') && route.request().method() === 'GET') {
      const items = reviewRemoved ? [] : [{ _id: 'admin-review', rating: 1, comment: 'The entrance was not step-free.', createdAt: '2026-12-20T00:00:00.000Z', author: { name: 'Community Member' }, facility: { name: 'Admin Test Cafe' } }];
      return route.fulfill({ json: { items, total: items.length, page: 1, pages: 1 } });
    }
    if (route.request().method() === 'DELETE') {
      if (path.includes('/facilities/')) facilityRemoved = true;
      if (path.includes('/reviews/')) reviewRemoved = true;
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fulfill({ status: 404, json: { message: 'Unexpected admin route.' } });
  });

  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('tab', { name: 'Sign in' }).click();
  await page.locator('#email').fill('admin@example.test');
  await page.locator('#password').fill('admin-ui-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
  await page.getByRole('button', { name: 'Admin', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Admin tools' })).toBeVisible();
  await expect(page.getByText('12', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Facilities', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Admin Test Cafe' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove facility' }).click();
  await page.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(page.locator('.admin-module .facility-success')).toContainText('Facility and its reviews removed.');
  await page.getByRole('button', { name: 'Reviews', exact: true }).click();
  await expect(page.getByText('The entrance was not step-free.')).toBeVisible();
  await page.getByRole('button', { name: 'Remove review' }).click();
  await page.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(page.locator('.admin-module .facility-success')).toContainText('Review removed.');
});

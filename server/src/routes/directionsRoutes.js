import { Router } from 'express';

const router = Router();
const ROUTER_URL = (process.env.ROUTING_SERVICE_URL || 'https://valhalla1.openstreetmap.de').replace(/\/$/, '');

function decodePolyline6(encoded) {
  let index = 0;
  let latitude = 0;
  let longitude = 0;
  const points = [];
  const read = () => {
    let result = 0;
    let shift = 0;
    let byte;
    do {
      if (index >= encoded.length) throw new Error('Invalid route geometry');
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (index < encoded.length) {
    latitude += read();
    longitude += read();
    points.push([latitude / 1e6, longitude / 1e6]);
  }
  return points;
}

router.post('/', async (request, response) => {
  const { origin, destination, preference } = request.body || {};
  const validCoordinate = (point) => point && Number.isFinite(point.latitude) && Number.isFinite(point.longitude)
    && Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180;
  if (!validCoordinate(origin) || !validCoordinate(destination)) {
    return response.status(400).json({ message: 'Enter valid start and destination coordinates.' });
  }
  const options = ['wheelchair', 'avoid-steps', 'reduce-hills'].includes(preference) ? preference : 'wheelchair';
  const pedestrian = { type: 'wheelchair' };
  if (options === 'avoid-steps') pedestrian.step_penalty = 300;
  if (options === 'reduce-hills') pedestrian.use_hills = 0.1;
  try {
    const upstream = await fetch(`${ROUTER_URL}/route`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-Id': process.env.ROUTING_CLIENT_ID || 'AccessAble local prototype' },
      body: JSON.stringify({ locations: [origin, destination].map(({ latitude, longitude }) => ({ lat: latitude, lon: longitude })), costing: 'pedestrian', costing_options: { pedestrian }, units: 'kilometers', directions_options: { units: 'kilometers' }, alternates: 2 }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await upstream.json();
    if (!upstream.ok || !data.trip?.legs?.[0]) {
      return response.status(502).json({ message: data.error || 'The routing service could not find a route. Try another start point.' });
    }
    const trips = [data.trip, ...(data.alternates || []).map((alternate) => alternate.trip || alternate)];
    const routes = trips.filter((trip) => trip?.legs?.[0]?.shape).map((trip) => {
      const leg = trip.legs[0];
      return {
        distanceKm: trip.summary.length,
        durationMinutes: Math.round(trip.summary.time / 60),
        coordinates: decodePolyline6(leg.shape),
        instructions: (leg.maneuvers || []).map(({ instruction, length, time }) => ({ instruction, distanceKm: length, durationMinutes: Math.round(time / 60) })),
      };
    });
    response.json({ routes });
  } catch (error) {
    response.status(502).json({ message: error.name === 'TimeoutError' ? 'The routing service took too long. Try again.' : 'Directions are temporarily unavailable. Try again later.' });
  }
});

export default router;

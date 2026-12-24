import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const categoryLabels = {
  accommodation: 'Accommodation', 'food-and-drink': 'Food and drink', healthcare: 'Healthcare',
  shopping: 'Shopping', transport: 'Transport', 'public-space': 'Public space',
  entertainment: 'Entertainment', education: 'Education', other: 'Other',
};
const featureLabels = {
  'step-free-access': 'Step-free access', ramp: 'Ramp', elevator: 'Elevator',
  'accessible-toilet': 'Accessible toilet', 'accessible-parking': 'Accessible parking',
  'wide-entrance': 'Wide entrance', seating: 'Seating', 'tactile-paving': 'Tactile paving',
  'braille-signage': 'Braille signage', 'hearing-loop': 'Hearing loop', 'staff-assistance': 'Staff assistance',
};
const API = import.meta.env.VITE_API_BASE_URL || '/api';

const facilityIcon = L.divIcon({
  className: 'access-marker-shell',
  html: '<span class="access-marker" aria-hidden="true"></span>',
  iconSize: [32, 40],
  iconAnchor: [16, 38],
  popupAnchor: [0, -34],
});

function validPoint(facility) {
  const coordinates = facility?.location?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;
  const [longitude, latitude] = coordinates.map(Number);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) return null;
  return [latitude, longitude];
}

function FitFacilities({ facilities }) {
  const map = useMap();
  const points = useMemo(() => facilities.map((facility) => validPoint(facility)).filter(Boolean), [facilities]);
  const pointsKey = points.map((point) => point.join(',')).join('|');

  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) map.setView(points[0], 14, { animate: true });
    else map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15, animate: true });
  }, [map, pointsKey]);

  return null;
}

function LocateUser({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position) map.flyTo([position.latitude, position.longitude], 15, { duration: 0.7 });
  }, [map, position]);
  return position ? <CircleMarker center={[position.latitude, position.longitude]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#2868bf', fillOpacity: 1 }}>
    <Popup>Your device location. This location is only used to center the map.</Popup>
  </CircleMarker> : null;
}

function FitRoute({ coordinates }) {
  const map = useMap();
  useEffect(() => {
    if (coordinates?.length > 1) map.fitBounds(L.latLngBounds(coordinates), { padding: [42, 42], maxZoom: 16 });
  }, [map, coordinates]);
  return null;
}

function StartPointPicker({ enabled, onPick }) {
  useMapEvents({ click(event) { if (enabled) onPick(event.latlng); } });
  return null;
}

export default function FacilityMap({ facilities, onViewFacility, favoriteIds, onToggleSaved }) {
  const [position, setPosition] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [locationError, setLocationError] = useState('');
  const [origin, setOrigin] = useState({ latitude: '', longitude: '' });
  const [destinationId, setDestinationId] = useState('');
  const [preference, setPreference] = useState('wheelchair');
  const [route, setRoute] = useState(null);
  const [routeIndex, setRouteIndex] = useState(0);
  const [mapPicking, setMapPicking] = useState(false);
  const [mapPickMessage, setMapPickMessage] = useState('');
  const [routeBusy, setRouteBusy] = useState(false);
  const [routeError, setRouteError] = useState('');

  async function planRoute(event) {
    event.preventDefault(); setRoute(null); setRouteError('');
    const destinationFacility = facilities.find((facility) => facility._id === destinationId);
    const point = validPoint(destinationFacility);
    const start = { latitude: Number(origin.latitude), longitude: Number(origin.longitude) };
    if (!point || !Number.isFinite(start.latitude) || !Number.isFinite(start.longitude) || Math.abs(start.latitude) > 90 || Math.abs(start.longitude) > 180) {
      setRouteError('Enter a valid start location and choose a facility with map coordinates.'); return;
    }
    setRouteBusy(true);
    try {
      const response = await fetch(`${API}/directions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ origin: start, destination: { latitude: point[0], longitude: point[1] }, preference }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Unable to plan this route.');
      if (!result.routes?.length) throw new Error('No route options were returned. Try another start point.');
      setRoute({ routes: result.routes, destinationName: destinationFacility.name });
      setRouteIndex(0);
    } catch (error) { setRouteError(error.message || 'Directions are unavailable. Please try again.'); }
    finally { setRouteBusy(false); }
  }

  function chooseStartOnMap(point) {
    setOrigin({ latitude: point.lat.toFixed(6), longitude: point.lng.toFixed(6) });
    setMapPicking(false); setMapPickMessage('Start point selected. Choose Get directions when ready.');
  }
  const selectedRoute = route?.routes?.[routeIndex];

  function locateMe() {
    setLocationError(''); setLocationMessage('');
    if (!navigator.geolocation) {
      setLocationError('Location is unavailable in this browser. You can still browse the map and list.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition((result) => {
      setPosition({ latitude: result.coords.latitude, longitude: result.coords.longitude });
      setOrigin({ latitude: result.coords.latitude.toFixed(6), longitude: result.coords.longitude.toFixed(6) });
      setLocationMessage('Map centered on your device location. Your location was not saved or sent to AccessAble.');
      setLocating(false);
    }, (error) => {
      const message = error.code === error.PERMISSION_DENIED
        ? 'Location permission was not granted. You can still browse facilities and move around the map.'
        : error.code === error.TIMEOUT
          ? 'We could not get your location in time. Try again or browse the map manually.'
          : 'Your device location is unavailable right now. You can still browse the map and list.';
      setLocationError(message); setLocating(false);
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
  }

  return <section className="facility-map-section" aria-label="Facility map">
    <div className="map-toolbar">
      <div className="map-location-copy">
        <p className="map-hint">Select a marker to view a facility. Use the map controls or keyboard to explore.</p>
        <p id="location-privacy-note" className="map-privacy-note">Near me only centers the map. If you request directions from that location, its coordinates are sent to the public routing service.</p>
      </div>
      <button type="button" className="near-me-button" onClick={locateMe} disabled={locating} aria-describedby="location-privacy-note">
        <span aria-hidden="true">◎</span> {locating ? 'Finding you…' : 'Near me'}
      </button>
    </div>
    {locationMessage && <p className="map-location-status" role="status">{locationMessage}</p>}
    {locationError && <p className="map-location-error" role="status">{locationError}</p>}
    <form className="route-planner" onSubmit={planRoute} aria-labelledby="route-planner-title">
      <div className="route-planner-heading"><div><h2 id="route-planner-title">Plan an accessible route</h2><p>Uses Valhalla’s wheelchair routing preferences with OpenStreetMap data. Check route conditions locally; mapped access data can be incomplete.</p></div></div>
      <div className="route-planner-fields">
        <label>Start latitude<input type="number" required step="any" min="-90" max="90" value={origin.latitude} onChange={(event) => setOrigin({ ...origin, latitude: event.target.value })} placeholder="e.g. 40.7128" /></label>
        <label>Start longitude<input type="number" required step="any" min="-180" max="180" value={origin.longitude} onChange={(event) => setOrigin({ ...origin, longitude: event.target.value })} placeholder="e.g. -74.0060" /></label>
        <label>Destination facility<select required value={destinationId} onChange={(event) => setDestinationId(event.target.value)}><option value="">Choose a facility</option>{facilities.filter((facility) => validPoint(facility)).map((facility) => <option key={facility._id} value={facility._id}>{facility.name}</option>)}</select></label>
        <label>Route preference<select value={preference} onChange={(event) => setPreference(event.target.value)}><option value="wheelchair">Wheelchair-aware route</option><option value="avoid-steps">Penalize stairs more</option><option value="reduce-hills">Prefer fewer hills</option></select></label>
      </div>
      <div className="route-planner-actions"><button type="button" className="quiet-button" onClick={locateMe} disabled={locating}>{locating ? 'Finding location…' : 'Use my location'}</button><button type="button" className={`quiet-button ${mapPicking ? 'selected' : ''}`} aria-pressed={mapPicking} onClick={() => { setMapPicking((active) => !active); setMapPickMessage(''); }}>{mapPicking ? 'Click the map to set start' : 'Choose start on map'}</button><button type="submit" className="facility-primary" disabled={routeBusy || !facilities.some((facility) => validPoint(facility))}>{routeBusy ? 'Planning routes…' : 'Get directions'}</button></div>
      {mapPickMessage && <p className="map-location-status" role="status">{mapPickMessage}</p>}
      <p className="route-privacy-note">When you choose Get directions, the start coordinates and destination coordinates are sent through AccessAble’s server to the public Valhalla routing service. Your route is not saved.</p>
      {routeError && <p className="map-location-error" role="alert">{routeError}</p>}
      {selectedRoute && <div className="route-result" aria-live="polite"><h3>Route to {route.destinationName}</h3>
        {route.routes.length > 1 && <div className="route-alternatives" role="group" aria-label="Choose a route"><span>Route options</span>{route.routes.map((option, index) => <button type="button" key={`${index}-${option.distanceKm}`} className={routeIndex === index ? 'selected' : ''} aria-pressed={routeIndex === index} onClick={() => setRouteIndex(index)}>Option {index + 1}<small>{option.distanceKm.toFixed(1)} km · {option.durationMinutes} min</small></button>)}</div>}
        <p>{selectedRoute.distanceKm.toFixed(1)} km · about {selectedRoute.durationMinutes} min wheelchair-aware estimate</p><details><summary>Turn-by-turn directions</summary><ol>{selectedRoute.instructions.map((instruction, index) => <li key={`${index}-${instruction.instruction}`}>{instruction.instruction} <span>({instruction.distanceKm.toFixed(2)} km)</span></li>)}</ol></details></div>}
    </form>
    {!facilities.length && <p className="map-empty-note" role="status">No facilities match these filters. Adjust the filters or try another area.</p>}
    <div className={`facility-leaflet-map ${mapPicking ? 'map-picking-start' : ''}`} aria-label="Map with OpenStreetMap tiles and facility markers">
      <MapContainer center={[20, 0]} zoom={2} minZoom={2} maxZoom={19} scrollWheelZoom keyboard zoomControl>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitFacilities facilities={facilities} />
        <StartPointPicker enabled={mapPicking} onPick={chooseStartOnMap} />
        {selectedRoute && <><FitRoute coordinates={selectedRoute.coordinates} />{route.routes.map((option, index) => <Polyline key={`route-${index}`} positions={option.coordinates} pathOptions={{ color: index === routeIndex ? '#245fce' : '#75849a', weight: index === routeIndex ? 7 : 4, opacity: index === routeIndex ? 0.9 : 0.38, dashArray: index === routeIndex ? undefined : '8 8' }} />)}<CircleMarker center={selectedRoute.coordinates[0]} radius={8} pathOptions={{ color: '#fff', weight: 3, fillColor: '#2868bf', fillOpacity: 1 }}><Popup>Route start</Popup></CircleMarker><CircleMarker center={selectedRoute.coordinates.at(-1)} radius={8} pathOptions={{ color: '#fff', weight: 3, fillColor: '#d14e3e', fillOpacity: 1 }}><Popup>Destination: {route.destinationName}</Popup></CircleMarker></>}
        <LocateUser position={position} />
        {facilities.map((facility) => {
          const point = validPoint(facility);
          if (!point) return null;
          return <Marker key={facility._id} position={point} icon={facilityIcon} keyboard title={facility.name} alt={`Facility: ${facility.name}`}>
            <Popup className="facility-marker-popup">
              <div className="marker-popup-content">
                <span className="marker-popup-category">{categoryLabels[facility.category] || facility.category}</span>
                <h3>{facility.name}</h3>
                {facility._accessMatchCount > 0 && <p className="marker-match-count">Matches {facility._accessMatchCount} of your saved access needs</p>}
                <p>{[facility.address?.street, facility.address?.city, facility.address?.country].filter(Boolean).join(', ')}</p>
                <ul aria-label="Accessibility features">{(facility.accessibilityFeatures || []).slice(0, 3).map((feature) => <li key={feature}>{featureLabels[feature] || feature}</li>)}</ul>
                <button type="button" className="marker-detail-button" onClick={() => onViewFacility(facility._id)}>View facility details</button>
                {onToggleSaved && <button type="button" className="marker-detail-button marker-save-button" aria-pressed={favoriteIds?.has(facility._id)} onClick={() => onToggleSaved(facility)}>{favoriteIds?.has(facility._id) ? 'Saved place' : 'Save place'}</button>}
              </div>
            </Popup>
          </Marker>;
        })}
      </MapContainer>
    </div>
    <p className="map-data-note">Map tiles © OpenStreetMap contributors. Marker locations come from the facility directory.</p>
  </section>;
}

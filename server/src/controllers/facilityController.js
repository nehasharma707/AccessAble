import mongoose from 'mongoose';
import Facility, { ACCESSIBILITY_FEATURES, FACILITY_CATEGORIES } from '../models/Facility.js';
import Review from '../models/Review.js';
import User from '../models/User.js';

const fields = ['name', 'category', 'description', 'address', 'latitude', 'longitude', 'accessibilityFeatures'];

function validateFacility(input) {
  const errors = [];
  for (const key of Object.keys(input)) {
    if (!fields.includes(key)) errors.push(`Unexpected field: ${key}.`);
  }
  if (typeof input.name !== 'string' || input.name.trim().length < 2 || input.name.trim().length > 120) errors.push('Name must be 2–120 characters.');
  if (!FACILITY_CATEGORIES.includes(input.category)) errors.push('Choose a valid category.');
  if (typeof input.description !== 'string' || input.description.trim().length < 10 || input.description.trim().length > 2000) errors.push('Description must be 10–2,000 characters.');

  const address = input.address;
  const cleanAddress = {};
  if (!address || typeof address !== 'object' || Array.isArray(address)) {
    errors.push('Provide a complete address.');
  } else {
    for (const [key, required, max] of [['street', true, 160], ['city', true, 100], ['region', false, 100], ['postalCode', false, 24], ['country', true, 100]]) {
      const value = address[key] ?? '';
      if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) errors.push(`${key} is required and must be at most ${max} characters.`);
      else cleanAddress[key] = value.trim();
    }
    for (const key of Object.keys(address)) if (!['street', 'city', 'region', 'postalCode', 'country'].includes(key)) errors.push(`Unexpected address field: ${key}.`);
  }

  const validCoordinateInput = (value) => (typeof value === 'number' || typeof value === 'string') && String(value).trim() !== '' && Number.isFinite(Number(value));
  const latitude = validCoordinateInput(input.latitude) ? Number(input.latitude) : Number.NaN;
  const longitude = validCoordinateInput(input.longitude) ? Number(input.longitude) : Number.NaN;
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    errors.push('Enter a valid latitude (−90 to 90) and longitude (−180 to 180).');
  }
  const features = input.accessibilityFeatures ?? [];
  if (!Array.isArray(features) || features.length > ACCESSIBILITY_FEATURES.length || features.some((feature) => !ACCESSIBILITY_FEATURES.includes(feature))) errors.push('Choose only supported accessibility features.');

  return { errors, values: {
    name: typeof input.name === 'string' ? input.name.trim() : '',
    category: input.category,
    description: typeof input.description === 'string' ? input.description.trim() : '',
    address: cleanAddress,
    location: { type: 'Point', coordinates: [longitude, latitude] },
    accessibilityFeatures: Array.isArray(features) ? [...new Set(features)] : [],
  } };
}

export async function listFacilities(request, response, next) {
  try {
    const page = Math.max(1, Number.parseInt(request.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(request.query.limit, 10) || 12));
    const filter = {};
    if (request.query.category) {
      if (!FACILITY_CATEGORIES.includes(request.query.category)) return response.status(400).json({ message: 'Unknown facility category.' });
      filter.category = request.query.category;
    }
    if (request.query.feature) {
      if (!ACCESSIBILITY_FEATURES.includes(request.query.feature)) return response.status(400).json({ message: 'Unknown accessibility feature.' });
      filter.accessibilityFeatures = request.query.feature;
    }
    if (request.query.q) {
      const q = String(request.query.q).trim().slice(0, 100);
      if (q) {
        const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const search = new RegExp(escaped, 'i');
        filter.$or = [{ name: search }, { description: search }, { 'address.street': search }, { 'address.city': search }, { 'address.region': search }, { 'address.country': search }];
      }
    }
    const [items, total] = await Promise.all([
      Facility.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).populate('owner', 'name'),
      Facility.countDocuments(filter),
    ]);
    return response.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
  } catch (error) { return next(error); }
}

export async function getFacility(request, response, next) {
  if (!mongoose.isValidObjectId(request.params.id)) return response.status(400).json({ message: 'Invalid facility ID.' });
  try {
    const facility = await Facility.findById(request.params.id).populate('owner', 'name');
    if (!facility) return response.status(404).json({ message: 'Facility not found.' });
    return response.json({ facility });
  } catch (error) { return next(error); }
}

export async function listNearbyFacilities(request, response, next) {
  const latitude = Number(request.query.lat);
  const longitude = Number(request.query.lng);
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    return response.status(400).json({ message: 'Provide valid latitude and longitude coordinates.' });
  }
  try {
    const query = {};
    if (request.query.exclude && mongoose.isValidObjectId(request.query.exclude)) query._id = { $ne: new mongoose.Types.ObjectId(request.query.exclude) };
    const items = await Facility.aggregate([
      { $geoNear: { near: { type: 'Point', coordinates: [longitude, latitude] }, key: 'location', distanceField: 'distanceMeters', spherical: true, maxDistance: 20000, query } },
      { $limit: 6 },
    ]);
    return response.json({ items: items.map((item) => ({ ...item, distanceKm: item.distanceMeters / 1000 })) });
  } catch (error) { return next(error); }
}

export async function listMyFacilities(request, response, next) {
  try {
    const facilities = await Facility.find({ owner: request.user.id }).sort({ updatedAt: -1 });
    return response.json({ items: facilities });
  } catch (error) { return next(error); }
}

export async function createFacility(request, response, next) {
  const { errors, values } = validateFacility(request.body || {});
  if (errors.length) return response.status(400).json({ message: 'Please correct the facility details.', errors });
  try {
    const facility = await Facility.create({ ...values, owner: request.user.id });
    request.app.get('io')?.emit('facilities:changed', { action: 'created' });
    return response.status(201).json({ facility });
  } catch (error) { return next(error); }
}

export async function updateFacility(request, response, next) {
  if (!mongoose.isValidObjectId(request.params.id)) return response.status(400).json({ message: 'Invalid facility ID.' });
  const { errors, values } = validateFacility(request.body || {});
  if (errors.length) return response.status(400).json({ message: 'Please correct the facility details.', errors });
  try {
    const facility = await Facility.findOneAndUpdate({ _id: request.params.id, owner: request.user.id }, values, { returnDocument: 'after', runValidators: true });
    if (!facility) return response.status(404).json({ message: 'Facility not found or you do not own it.' });
    request.app.get('io')?.emit('facilities:changed', { action: 'updated' });
    return response.json({ facility });
  } catch (error) { return next(error); }
}

export async function deleteFacility(request, response, next) {
  if (!mongoose.isValidObjectId(request.params.id)) return response.status(400).json({ message: 'Invalid facility ID.' });
  try {
    const facility = await Facility.findOneAndDelete({ _id: request.params.id, owner: request.user.id });
    if (!facility) return response.status(404).json({ message: 'Facility not found or you do not own it.' });
    await Review.deleteMany({ facility: facility._id });
    await User.updateMany({ favoriteFacilities: facility._id }, { $pull: { favoriteFacilities: facility._id } });
    request.app.get('io')?.emit('facilities:changed', { action: 'deleted' });
    return response.status(204).end();
  } catch (error) { return next(error); }
}

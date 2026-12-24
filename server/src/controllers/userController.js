import User from '../models/User.js';
import { ACCESSIBILITY_FEATURES } from '../models/Facility.js';
import mongoose from 'mongoose';
import Facility from '../models/Facility.js';

export function getProfile(request, response) {
  return response.json({ user: request.user.toJSON() });
}

export async function listFavorites(request, response, next) {
  try {
    const user = await User.findById(request.user.id).populate({ path: 'favoriteFacilities', populate: { path: 'owner', select: 'name' } });
    return response.json({ items: user.favoriteFacilities.filter(Boolean) });
  } catch (error) { return next(error); }
}

export async function addFavorite(request, response, next) {
  if (!mongoose.isValidObjectId(request.params.facilityId)) return response.status(400).json({ message: 'Invalid facility ID.' });
  try {
    const exists = await Facility.exists({ _id: request.params.facilityId });
    if (!exists) return response.status(404).json({ message: 'Facility not found.' });
    await User.updateOne({ _id: request.user.id }, { $addToSet: { favoriteFacilities: request.params.facilityId } });
    return response.status(204).end();
  } catch (error) { return next(error); }
}

export async function removeFavorite(request, response, next) {
  if (!mongoose.isValidObjectId(request.params.facilityId)) return response.status(400).json({ message: 'Invalid facility ID.' });
  try {
    await User.updateOne({ _id: request.user.id }, { $pull: { favoriteFacilities: request.params.facilityId } });
    return response.status(204).end();
  } catch (error) { return next(error); }
}

export async function updateProfile(request, response, next) {
  try {
    const updates = {};
    if (request.body.name !== undefined) {
      if (typeof request.body.name !== 'string' || request.body.name.trim().length < 2 || request.body.name.trim().length > 80) {
        return response.status(400).json({ message: 'Name must be between 2 and 80 characters.' });
      }
      updates.name = request.body.name.trim();
    }
    if (request.body.mobilityPreferences !== undefined) {
      const allowed = new Set(['wheelchair', 'limited-mobility', 'elderly', 'caregiver', 'other']);
      const preferences = request.body.mobilityPreferences;
      if (!Array.isArray(preferences) || preferences.length > 5 || preferences.some((item) => !allowed.has(item))) {
        return response.status(400).json({ message: 'Invalid mobility preferences.' });
      }
      updates.mobilityPreferences = [...new Set(preferences)];
    }
    if (request.body.accessNeeds !== undefined) {
      const accessNeeds = request.body.accessNeeds;
      if (!Array.isArray(accessNeeds) || accessNeeds.length > ACCESSIBILITY_FEATURES.length || accessNeeds.some((item) => !ACCESSIBILITY_FEATURES.includes(item))) {
        return response.status(400).json({ message: 'Choose only supported accessibility features.' });
      }
      updates.accessNeeds = [...new Set(accessNeeds)];
    }
    const user = await User.findByIdAndUpdate(request.user.id, updates, { returnDocument: 'after', runValidators: true });
    return response.json({ user: user.toJSON() });
  } catch (error) {
    return next(error);
  }
}

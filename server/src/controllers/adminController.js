import mongoose from 'mongoose';
import Facility from '../models/Facility.js';
import Review from '../models/Review.js';
import User from '../models/User.js';

export async function getSummary(_request, response, next) {
  try {
    const [users, facilities, reviews, ratings] = await Promise.all([
      User.countDocuments(), Facility.countDocuments(), Review.countDocuments(),
      Review.aggregate([{ $group: { _id: null, average: { $avg: '$rating' } } }]),
    ]);
    return response.json({ users, facilities, reviews, averageRating: ratings[0]?.average || 0 });
  } catch (error) { return next(error); }
}

export async function listFacilities(request, response, next) {
  try {
    const page = Math.max(1, Number.parseInt(request.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(request.query.limit, 10) || 20));
    const filter = {};
    if (request.query.q) {
      const query = String(request.query.q).trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (query) filter.$or = [{ name: new RegExp(query, 'i') }, { 'address.city': new RegExp(query, 'i') }, { 'address.country': new RegExp(query, 'i') }];
    }
    const [items, total] = await Promise.all([
      Facility.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('owner', 'name email'),
      Facility.countDocuments(filter),
    ]);
    return response.json({ items, total, page, pages: Math.ceil(total / limit) });
  } catch (error) { return next(error); }
}

export async function listReviews(request, response, next) {
  try {
    const page = Math.max(1, Number.parseInt(request.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(request.query.limit, 10) || 20));
    const [items, total] = await Promise.all([
      Review.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('author', 'name email').populate('facility', 'name'),
      Review.countDocuments(),
    ]);
    return response.json({ items, total, page, pages: Math.ceil(total / limit) });
  } catch (error) { return next(error); }
}

export async function removeReview(request, response, next) {
  if (!mongoose.isValidObjectId(request.params.id)) return response.status(400).json({ message: 'Invalid review ID.' });
  try {
    const result = await Review.findByIdAndDelete(request.params.id);
    if (!result) return response.status(404).json({ message: 'Review not found.' });
    return response.status(204).end();
  } catch (error) { return next(error); }
}

export async function removeFacility(request, response, next) {
  if (!mongoose.isValidObjectId(request.params.id)) return response.status(400).json({ message: 'Invalid facility ID.' });
  try {
    const facility = await Facility.findById(request.params.id);
    if (!facility) return response.status(404).json({ message: 'Facility not found.' });
    await Review.deleteMany({ facility: facility.id });
    await User.updateMany({ favoriteFacilities: facility.id }, { $pull: { favoriteFacilities: facility.id } });
    await facility.deleteOne();
    request.app.get('io')?.emit('facilities:changed', { action: 'deleted' });
    return response.status(204).end();
  } catch (error) { return next(error); }
}

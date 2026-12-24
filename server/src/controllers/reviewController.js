import mongoose from 'mongoose';
import Facility from '../models/Facility.js';
import Review from '../models/Review.js';

function validId(id) { return mongoose.isValidObjectId(id); }

export async function listReviews(request, response, next) {
  if (!validId(request.params.facilityId)) return response.status(400).json({ message: 'Invalid facility ID.' });
  try {
    const exists = await Facility.exists({ _id: request.params.facilityId });
    if (!exists) return response.status(404).json({ message: 'Facility not found.' });
    const page = Math.max(1, Number.parseInt(request.query.page, 10) || 1);
    const limit = Math.min(30, Math.max(1, Number.parseInt(request.query.limit, 10) || 10));
    const filter = { facility: request.params.facilityId };
    const [items, total, summary] = await Promise.all([
      Review.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('author', 'name'),
      Review.countDocuments(filter),
      Review.aggregate([{ $match: { facility: new mongoose.Types.ObjectId(request.params.facilityId) } }, { $group: { _id: null, average: { $avg: '$rating' } } }]),
    ]);
    return response.json({ items, total, average: summary[0]?.average || 0, page, limit, pages: Math.ceil(total / limit) });
  } catch (error) { return next(error); }
}

export async function getMyReview(request, response, next) {
  if (!validId(request.params.facilityId)) return response.status(400).json({ message: 'Invalid facility ID.' });
  try {
    const review = await Review.findOne({ facility: request.params.facilityId, author: request.user.id });
    return response.json({ review });
  } catch (error) { return next(error); }
}

export async function saveReview(request, response, next) {
  if (!validId(request.params.facilityId)) return response.status(400).json({ message: 'Invalid facility ID.' });
  const rating = Number(request.body?.rating);
  const comment = typeof request.body?.comment === 'string' ? request.body.comment.trim() : '';
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length < 10 || comment.length > 1000) {
    return response.status(400).json({ message: 'Choose a rating from 1 to 5 and write a comment of 10–1,000 characters.' });
  }
  try {
    const exists = await Facility.exists({ _id: request.params.facilityId });
    if (!exists) return response.status(404).json({ message: 'Facility not found.' });
    const review = await Review.findOneAndUpdate(
      { facility: request.params.facilityId, author: request.user.id },
      { $set: { rating, comment } },
      { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
    ).populate('author', 'name');
    return response.status(200).json({ review });
  } catch (error) {
    if (error.code === 11000) return response.status(409).json({ message: 'A review already exists for this account. Refresh and edit it instead.' });
    return next(error);
  }
}

export async function deleteMyReview(request, response, next) {
  if (!validId(request.params.facilityId)) return response.status(400).json({ message: 'Invalid facility ID.' });
  try {
    await Review.findOneAndDelete({ facility: request.params.facilityId, author: request.user.id });
    return response.status(204).end();
  } catch (error) { return next(error); }
}

import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema({
  facility: { type: mongoose.Schema.Types.ObjectId, ref: 'Facility', required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
  comment: { type: String, required: true, trim: true, minlength: 10, maxlength: 1000 },
}, { timestamps: true, toJSON: { virtuals: true, transform: (_doc, ret) => {
  delete ret.__v;
  return ret;
} } });

reviewSchema.index({ facility: 1, author: 1 }, { unique: true });
reviewSchema.index({ facility: 1, createdAt: -1 });

export default mongoose.model('Review', reviewSchema);

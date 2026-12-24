import mongoose from 'mongoose';
import { ACCESSIBILITY_FEATURES } from './Facility.js';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['user', 'admin'], default: 'user', index: true },
  mobilityPreferences: {
    type: [String],
    enum: ['wheelchair', 'limited-mobility', 'elderly', 'caregiver', 'other'],
    default: [],
  },
  accessNeeds: { type: [{ type: String, enum: ACCESSIBILITY_FEATURES }], default: [] },
  favoriteFacilities: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Facility' }], default: [] },
}, { timestamps: true, toJSON: { virtuals: true, transform: (_doc, ret) => {
  delete ret.passwordHash;
  delete ret.__v;
  return ret;
} } });

export default mongoose.model('User', userSchema);

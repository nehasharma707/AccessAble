import mongoose from 'mongoose';

export const FACILITY_CATEGORIES = [
  'accommodation', 'food-and-drink', 'healthcare', 'shopping', 'transport',
  'public-space', 'entertainment', 'education', 'other',
];

export const ACCESSIBILITY_FEATURES = [
  'step-free-access', 'ramp', 'elevator', 'accessible-toilet', 'accessible-parking',
  'wide-entrance', 'seating', 'tactile-paving', 'braille-signage', 'hearing-loop', 'staff-assistance',
];

const facilitySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  category: { type: String, required: true, enum: FACILITY_CATEGORIES, index: true },
  description: { type: String, required: true, trim: true, minlength: 10, maxlength: 2000 },
  address: {
    street: { type: String, required: true, trim: true, maxlength: 160 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    region: { type: String, trim: true, maxlength: 100, default: '' },
    postalCode: { type: String, trim: true, maxlength: 24, default: '' },
    country: { type: String, required: true, trim: true, maxlength: 100 },
  },
  location: {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (coordinates) => coordinates.length === 2 &&
          Number.isFinite(coordinates[0]) && coordinates[0] >= -180 && coordinates[0] <= 180 &&
          Number.isFinite(coordinates[1]) && coordinates[1] >= -90 && coordinates[1] <= 90,
        message: 'Map coordinates must include valid longitude and latitude values.',
      },
    },
  },
  accessibilityFeatures: {
    type: [{ type: String, enum: ACCESSIBILITY_FEATURES }],
    default: [],
    validate: (features) => features.length <= ACCESSIBILITY_FEATURES.length,
  },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
}, { timestamps: true, toJSON: { virtuals: true, transform: (_doc, ret) => {
  delete ret.__v;
  return ret;
} } });

facilitySchema.index({ location: '2dsphere' });
facilitySchema.index({ name: 'text', description: 'text', 'address.street': 'text', 'address.city': 'text', 'address.region': 'text', 'address.country': 'text' });

export default mongoose.model('Facility', facilitySchema);

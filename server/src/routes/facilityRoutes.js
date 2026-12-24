import { Router } from 'express';
import {
  createFacility, deleteFacility, getFacility, listFacilities, listMyFacilities, updateFacility,
  listNearbyFacilities,
} from '../controllers/facilityController.js';
import requireAuth from '../middleware/requireAuth.js';
import { deleteMyReview, getMyReview, listReviews, saveReview } from '../controllers/reviewController.js';

const router = Router();
router.get('/', listFacilities);
router.get('/mine', requireAuth, listMyFacilities);
router.post('/', requireAuth, createFacility);
router.get('/nearby', listNearbyFacilities);
router.get('/:id', getFacility);
router.patch('/:id', requireAuth, updateFacility);
router.delete('/:id', requireAuth, deleteFacility);
router.get('/:facilityId/reviews', listReviews);
router.get('/:facilityId/reviews/mine', requireAuth, getMyReview);
router.post('/:facilityId/reviews', requireAuth, saveReview);
router.delete('/:facilityId/reviews/mine', requireAuth, deleteMyReview);

export default router;

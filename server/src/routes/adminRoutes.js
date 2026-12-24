import { Router } from 'express';
import { getSummary, listFacilities, listReviews, removeFacility, removeReview } from '../controllers/adminController.js';
import requireAdmin from '../middleware/requireAdmin.js';
import requireAuth from '../middleware/requireAuth.js';

const router = Router();
router.use(requireAuth, requireAdmin);
router.get('/summary', getSummary);
router.get('/facilities', listFacilities);
router.delete('/facilities/:id', removeFacility);
router.get('/reviews', listReviews);
router.delete('/reviews/:id', removeReview);

export default router;

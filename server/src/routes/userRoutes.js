import { Router } from 'express';
import { addFavorite, getProfile, listFavorites, removeFavorite, updateProfile } from '../controllers/userController.js';
import requireAuth from '../middleware/requireAuth.js';

const router = Router();
router.use(requireAuth);
router.get('/me', getProfile);
router.patch('/me', updateProfile);
router.get('/me/favorites', listFavorites);
router.post('/me/favorites/:facilityId', addFavorite);
router.delete('/me/favorites/:facilityId', removeFavorite);

export default router;

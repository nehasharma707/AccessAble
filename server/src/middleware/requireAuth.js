import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export default async function requireAuth(request, response, next) {
  const [scheme, token] = (request.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return response.status(401).json({ message: 'Authentication required.' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return response.status(401).json({ message: 'Invalid or expired session.' });
  }

  try {
    const user = await User.findById(payload.sub);
    if (!user) return response.status(401).json({ message: 'Session is no longer valid.' });
    request.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createSession(user) {
  const token = jwt.sign({}, process.env.JWT_SECRET, {
    subject: user.id,
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
  });
  return { token, user: user.toJSON() };
}

export async function signup(request, response, next) {
  try {
    const name = typeof request.body.name === 'string' ? request.body.name.trim() : '';
    const email = typeof request.body.email === 'string' ? request.body.email.trim().toLowerCase() : '';
    const password = request.body.password;
    if (name.length < 2 || name.length > 80 || !emailPattern.test(email) || email.length > 254 ||
        typeof password !== 'string' || password.length < 10 || Buffer.byteLength(password, 'utf8') > 72) {
      return response.status(400).json({ message: 'Provide a name, valid email, and password of 10–72 characters.' });
    }

    const existing = await User.exists({ email });
    if (existing) return response.status(409).json({ message: 'An account with that email already exists.' });
    const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12) });
    return response.status(201).json(createSession(user));
  } catch (error) {
    if (error.code === 11000) return response.status(409).json({ message: 'An account with that email already exists.' });
    return next(error);
  }
}

export async function login(request, response, next) {
  try {
    const email = typeof request.body.email === 'string' ? request.body.email.trim().toLowerCase() : '';
    const password = request.body.password;
    if (!emailPattern.test(email) || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) {
      return response.status(400).json({ message: 'Enter a valid email and password.' });
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    const matches = user && await bcrypt.compare(password, user.passwordHash);
    if (!matches) return response.status(401).json({ message: 'Email or password is incorrect.' });
    return response.json(createSession(user));
  } catch (error) {
    return next(error);
  }
}

import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import errorHandler from './middleware/errorHandler.js';
import facilityRoutes from './routes/facilityRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import directionsRoutes from './routes/directionsRoutes.js';
import isAllowedClientOrigin from './config/clientOrigin.js';

const app = express();

if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
app.use(helmet());
app.use((request, response, next) => cors({ origin: (origin, callback) => callback(null, isAllowedClientOrigin(origin, request)) })(request, response, next));
app.use(express.json({ limit: '10kb' }));

app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Too many requests. Please try again later.' } }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Too many sign-in attempts. Please try again later.' } }), authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/facilities', facilityRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/directions', directionsRoutes);

app.get('/api/health/live', (_request, response) => {
  response.json({ status: 'ok', service: 'accessable-api' });
});

app.get('/api/health', (_request, response) => {
  const ready = mongoose.connection.readyState === 1;
  response.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable', service: 'accessable-api', database: ready ? 'connected' : 'disconnected' });
});

const clientDist = process.env.CLIENT_DIST_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (existsSync(path.join(clientDist, 'index.html'))) {
  app.use(express.static(clientDist, { index: false, maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
  app.use((request, response, next) => {
    const reserved = request.path === '/api' || request.path.startsWith('/api/') || request.path === '/socket.io' || request.path.startsWith('/socket.io/');
    if (request.method === 'GET' && !reserved && request.accepts('html')) return response.sendFile(path.join(clientDist, 'index.html'));
    return next();
  });
}

app.use(errorHandler);

export default app;

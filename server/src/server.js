import 'dotenv/config';
import mongoose from 'mongoose';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import app from './app.js';
import isAllowedClientOrigin from './config/clientOrigin.js';

const port = Number(process.env.PORT) || 5000;

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || process.env.JWT_SECRET.startsWith('replace-')) {
  throw new Error('Set JWT_SECRET to a random value of at least 32 characters in server/.env.');
}

try {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/accessable');
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: true },
    allowRequest: (request, callback) => callback(null, isAllowedClientOrigin(request.headers.origin, request)),
  });
  app.set('io', io);
  io.on('connection', (socket) => socket.emit('realtime:ready'));
  httpServer.listen(port, () => console.log(`AccessAble API listening on http://localhost:${port}`));
} catch (error) {
  console.error('Could not connect to MongoDB:', error.message);
  process.exit(1);
}

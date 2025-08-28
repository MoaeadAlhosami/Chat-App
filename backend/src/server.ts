import http from 'http';
import express from 'express';
import helmet from 'helmet';
import { Server as IOServer } from 'socket.io';

import { env } from './config/env';
import { corsMiddleware } from './config/cors';
import { apiRateLimiter } from './config/rateLimit';
import { httpLogger } from './utils/logger';
import { notFoundHandler, errorHandler } from './middlewares/error';
import authRouter from './routes/auth';
import usersRouter from './routes/users';
import convRouter from './routes/conversations';
import msgRouter from './routes/messages';
import presenceRouter from './routes/presence';
import uploadRouter from './routes/upload';
import downloadRouter from './routes/download';

export function createServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  }));
  app.use(corsMiddleware);
  app.use(express.json({ limit: '10mb' }));
  app.use(httpLogger);
  // Serve static uploads BEFORE rate limiter to avoid 429 on media playback
  app.use('/uploads', express.static('uploads'));
  app.use(apiRateLimiter);

  app.get('/health', (req, res) => res.json({ ok: true, uptime: process.uptime() }));

  app.use('/auth', authRouter);
  app.use('/users', usersRouter);
  app.use('/conversations', convRouter);
  app.use('/messages', msgRouter);
  app.use('/presence', presenceRouter);
  app.use('/upload', uploadRouter);
  app.use('/download', downloadRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  const httpServer = http.createServer(app);
  const io = new IOServer(httpServer, {
    cors: {
      origin: [env.clientUrl],
      methods: ['GET', 'POST'],
      credentials: true
    }
  });

  return { app, httpServer, io };
}

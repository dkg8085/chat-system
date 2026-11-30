import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { authRoutes } from './routes/authRoutes';
import { chatRoutes } from './routes/chatRoutes';
import { userRoutes } from './routes/userRoutes';
import { errorHandler } from './middleware/error';
import { env } from './config/env';

export const app = express();
app.use(helmet());
app.use(cors({ origin: env.clientOrigins, credentials: true }));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/auth', authRoutes);
app.use('/chat', chatRoutes);
app.use('/user', userRoutes);
app.use(errorHandler);

// Bonus endpoints
app.get('/status', (_req, res) => res.json({ status: 'running' }));
app.get('/info', (_req, res) => res.json({ app: 'MyApp', version: '1.0.0' }));

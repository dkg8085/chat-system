import http from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from './config/env';
import { app } from './app';
import { initializeDatabase } from './models';
import { ChatMember } from './models/ChatMember';
import { User } from './models/User';

async function start() {
  await initializeDatabase();

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: env.clientOrigins, credentials: true },
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error('Authentication required'));
    }

    let userId: number;
    try {
      const payload = jwt.verify(token, env.jwtSecret);
      if (typeof payload === 'string' || typeof payload.userId !== 'number') {
        return next(new Error('Invalid token'));
      }
      userId = payload.userId;
    } catch {
      return next(new Error('Invalid token'));
    }

    let user: User | null;
    try {
      user = await User.findByPk(userId);
    } catch (error) {
      return next(error instanceof Error ? error : new Error('Could not authenticate socket'));
    }
    if (!user) return next(new Error('Invalid token'));
    socket.data.userId = user.id;
    return next();
  });

  io.on('connection', (socket) => {
    socket.on('chat:join', (chatId: unknown, acknowledge?: (result: { joined: boolean }) => void) => {
      if (typeof chatId !== 'number' || !Number.isInteger(chatId) || chatId <= 0) {
        acknowledge?.({ joined: false });
        return;
      }
      void ChatMember.findOne({ where: { chatId, userId: socket.data.userId } })
        .then(async (member) => {
          if (!member) {
            acknowledge?.({ joined: false });
            return;
          }
          await socket.join(`chat:${chatId}`);
          acknowledge?.({ joined: true });
        })
        .catch((error: unknown) => {
          console.error('Could not authorize socket chat join:', error);
          acknowledge?.({ joined: false });
        });
    });

    socket.on('chat:leave', (chatId: unknown) => {
      if (typeof chatId === 'number' && Number.isInteger(chatId) && chatId > 0) socket.leave(`chat:${chatId}`);
    });
  });

  app.set('io', io);
  server.listen(env.port, () => {
    console.log(`Chat API listening on port ${env.port}`);
  });
}

start().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

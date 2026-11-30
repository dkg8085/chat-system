import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { listDirectoryUsers, listUserChats } from '../controllers/userController';

export const userRoutes = Router();
userRoutes.get('/directory', authenticate, listDirectoryUsers);
userRoutes.get('/:userId/chats', authenticate, listUserChats);

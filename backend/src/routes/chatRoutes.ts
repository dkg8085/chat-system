import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorizeChat } from '../middleware/authorizeChat';
import { createChat, createGroupChat, deleteMessage, editMessage, getMessages, markRead, sendMessage, updateLastSeen } from '../controllers/chatController';

export const chatRoutes = Router();
chatRoutes.post('/create', authenticate, createChat);
chatRoutes.post('/group/create', authenticate, createGroupChat);
chatRoutes.post('/:chatId/message/send', authenticate, authorizeChat, sendMessage);
chatRoutes.get('/:chatId/messages', authenticate, authorizeChat, getMessages);
chatRoutes.post('/:chatId/message/:messageId/read', authenticate, authorizeChat, markRead);
chatRoutes.post('/:chatId/lastseen', authenticate, authorizeChat, updateLastSeen);
chatRoutes.patch('/:chatId/message/:messageId', authenticate, authorizeChat, editMessage);
chatRoutes.delete('/:chatId/message/:messageId', authenticate, authorizeChat, deleteMessage);

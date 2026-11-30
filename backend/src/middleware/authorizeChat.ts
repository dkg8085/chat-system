import { Request, Response, NextFunction } from 'express';
import { ChatMember } from '../models/ChatMember';

export const authorizeChat = async (req: Request, res: Response, next: NextFunction) => {
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });
  const chatId = Number(req.params.chatId);
  if (!Number.isInteger(chatId) || chatId <= 0) return res.status(400).json({ message: 'Invalid chatId' });

  const member = await ChatMember.findOne({ where: { chatId, userId: req.user.id } });
  if (!member) return res.status(403).json({ message: 'You are not a member of this chat' });
  return next();
};

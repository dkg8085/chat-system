import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { ChatService } from '../services/chatService';
import { User } from '../models/User';

const chatService = new ChatService();

export const listUserChats = async (req: Request, res: Response) => {
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId)) return res.status(400).json({ message: 'Invalid userId' });
  if (!req.user || req.user.id !== userId) return res.status(403).json({ message: 'You can only list your own chats' });
  return res.json(await chatService.listUserChats(userId));
};

export const listDirectoryUsers = async (req: Request, res: Response) => {
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });
  const users = await User.findAll({
    attributes: ['id', 'name'],
    where: { id: { [Op.ne]: req.user.id } },
    order: [['name', 'ASC']],
  });
  return res.json(users.map(({ id, name }) => ({ id, name })));
};

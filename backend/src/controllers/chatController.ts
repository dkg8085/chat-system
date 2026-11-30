import { Request, Response } from 'express';
import { z } from 'zod';
import { ChatService } from '../services/chatService';

const chatService = new ChatService();

export const createChat = async (req: Request, res: Response) => {
  const parsed = z.object({
    userAId: z.number().int().positive(),
    userBId: z.number().int().positive(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid input' });
  if (!req.user || (parsed.data.userAId !== req.user.id && parsed.data.userBId !== req.user.id)) {
    return res.status(403).json({ message: 'You must be a member of the chat you create' });
  }
  try {
    const chatId = await chatService.createOrGetDirectChat(parsed.data.userAId, parsed.data.userBId);
    return res.status(201).json({ chatId });
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Could not create chat' });
  }
};

export const createGroupChat = async (req: Request, res: Response) => {
  const parsed = z.object({
    name: z.string().trim().min(1).max(150),
    memberIds: z.array(z.number().int().positive()).min(2).max(100),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid input' });
  if (new Set(parsed.data.memberIds).size < 2) {
    return res.status(400).json({ message: 'A group needs at least two unique members' });
  }
  if (!req.user || !parsed.data.memberIds.includes(req.user.id)) {
    return res.status(403).json({ message: 'You must be a member of the group you create' });
  }

  try {
    const chatId = await chatService.createGroupChat(req.user.id, parsed.data.name, parsed.data.memberIds);
    return res.status(201).json({ chatId });
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Could not create group chat' });
  }
};

export const sendMessage = async (req: Request, res: Response) => {
  const parsed = z.object({
    senderId: z.number().int().positive(),
    text: z.string().trim().min(1).max(5000),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid input' });
  if (!req.user || parsed.data.senderId !== req.user.id) {
    return res.status(403).json({ message: 'senderId must match the authenticated user' });
  }

  const chatId = Number(req.params.chatId);
  if (!Number.isInteger(chatId)) return res.status(400).json({ message: 'Invalid chatId' });
  const message = await chatService.sendMessage(chatId, parsed.data.senderId, parsed.data.text);
  req.app.get('io')?.to(`chat:${chatId}`).emit('message:new', message);
  return res.status(201).json(message);
};

export const getMessages = async (req: Request, res: Response) => {
  const chatId = Number(req.params.chatId);
  const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
  if (!Number.isInteger(chatId) || chatId <= 0) return res.status(400).json({ message: 'Invalid chatId' });
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ message: 'limit must be an integer between 1 and 100' });
  }
  return res.json(await chatService.getMessages(chatId, limit));
};

export const markRead = async (req: Request, res: Response) => {
  const parsed = z.object({ userId: z.number().int().positive() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid input' });
  if (!req.user || parsed.data.userId !== req.user.id) {
    return res.status(403).json({ message: 'userId must match the authenticated user' });
  }

  const chatId = Number(req.params.chatId);
  const messageId = z.string().min(1).safeParse(req.params.messageId);
  if (!messageId.success) return res.status(400).json({ message: 'Invalid messageId' });
  const receipt = await chatService.markRead(chatId, messageId.data, parsed.data.userId);
  if (!receipt) return res.status(404).json({ message: 'Message not found' });
  req.app.get('io')?.to(`chat:${chatId}`).emit('message:read', receipt);
  return res.json(receipt);
};

export const updateLastSeen = async (req: Request, res: Response) => {
  const parsed = z.object({
    userId: z.number().int().positive(),
    messageId: z.string().min(1),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid input' });
  if (!req.user || parsed.data.userId !== req.user.id) {
    return res.status(403).json({ message: 'userId must match the authenticated user' });
  }

  const chatId = Number(req.params.chatId);
  const result = await chatService.updateLastSeen(chatId, parsed.data.userId, parsed.data.messageId);
  if (!result) return res.status(404).json({ message: 'Message not found' });
  req.app.get('io')?.to(`chat:${chatId}`).emit('chat:lastSeen', result);
  return res.json(result);
};

export const editMessage = async (req: Request, res: Response) => {
  const parsed = z.object({ text: z.string().trim().min(1).max(5000) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid input' });
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });
  const messageId = z.string().min(1).safeParse(req.params.messageId);
  if (!messageId.success) return res.status(400).json({ message: 'Invalid messageId' });

  const chatId = Number(req.params.chatId);
  const result = await chatService.editMessage(chatId, messageId.data, req.user.id, parsed.data.text);
  if (!result) return res.status(404).json({ message: 'Message not found' });
  req.app.get('io')?.to(`chat:${chatId}`).emit('message:edit', result);
  return res.json(result);
};

export const deleteMessage = async (req: Request, res: Response) => {
  if (!req.user) return res.status(401).json({ message: 'Authentication required' });
  const messageId = z.string().min(1).safeParse(req.params.messageId);
  if (!messageId.success) return res.status(400).json({ message: 'Invalid messageId' });

  const chatId = Number(req.params.chatId);
  const deleted = await chatService.deleteMessage(chatId, messageId.data, req.user.id);
  if (!deleted) return res.status(404).json({ message: 'Message not found' });
  req.app.get('io')?.to(`chat:${chatId}`).emit('message:delete', messageId.data);
  return res.status(204).end();
};

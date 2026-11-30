import { Op } from 'sequelize';
import { firestore, FieldValue } from '../config/firebase';
import { Chat } from '../models/Chat';
import { ChatMember } from '../models/ChatMember';
import { User } from '../models/User';

export class ChatService {
  async createOrGetDirectChat(userAId: number, userBId: number) {
    if (!Number.isInteger(userAId) || !Number.isInteger(userBId)) throw new Error('Valid user IDs are required');
    if (userAId === userBId) throw new Error('A direct chat requires two different users');

    const users = await User.findAll({ where: { id: { [Op.in]: [userAId, userBId] } } });
    if (users.length !== 2) throw new Error('One or both users do not exist');

    const userAChats = await ChatMember.findAll({ attributes: ['chatId'], where: { userId: userAId } });
    const chatIds = userAChats.map((row) => row.chatId);

    if (chatIds.length) {
      const directChats = await Chat.findAll({ where: { id: { [Op.in]: chatIds }, type: 'direct' } });
      for (const chat of directChats) {
        const members = await ChatMember.findAll({ attributes: ['userId'], where: { chatId: chat.id } });
        const memberIds = members.map((member) => member.userId).sort((a, b) => a - b);
        const isMatchingDirectChat =
          memberIds.length === 2 &&
          memberIds[0] === Math.min(userAId, userBId) &&
          memberIds[1] === Math.max(userAId, userBId);
        if (isMatchingDirectChat) {
          return chat.id;
        }
      }
    }

    const chat = await Chat.create({ type: 'direct', name: null });
    await ChatMember.bulkCreate([
      { chatId: chat.id, userId: userAId },
      { chatId: chat.id, userId: userBId },
    ]);

    await firestore.collection('chats').doc(String(chat.id)).set({
      chatId: chat.id,
      type: 'direct',
      memberIds: [userAId, userBId],
      createdAt: FieldValue.serverTimestamp(),
    });

    return chat.id;
  }

  async createGroupChat(creatorId: number, name: string, memberIds: number[]) {
    const members = [...new Set(memberIds)];
    if (members.length < 2) throw new Error('A group needs at least two unique members');
    if (!members.includes(creatorId)) throw new Error('The creator must be a chat member');

    const users = await User.findAll({ where: { id: { [Op.in]: members } } });
    if (users.length !== members.length) throw new Error('One or more users do not exist');

    const chat = await Chat.create({ type: 'group', name });
    await ChatMember.bulkCreate(members.map((userId) => ({ chatId: chat.id, userId })));

    try {
      await firestore.collection('chats').doc(String(chat.id)).set({
        chatId: chat.id,
        type: 'group',
        name,
        memberIds: members,
        createdAt: FieldValue.serverTimestamp(),
      });
    } catch (error) {
      await ChatMember.destroy({ where: { chatId: chat.id } });
      await Chat.destroy({ where: { id: chat.id } });
      throw error;
    }

    return chat.id;
  }

  async sendMessage(chatId: number, senderId: number, text: string) {
    const messageRef = await firestore.collection('chats').doc(String(chatId)).collection('messages').add({
      chatId,
      senderId,
      text,
      timestamp: FieldValue.serverTimestamp(),
      edited: false,
      deleted: false,
    });

    const snapshot = await messageRef.get();
    const data = snapshot.data();
    return {
      id: snapshot.id,
      chatId,
      senderId,
      text,
      timestamp: data?.timestamp?.toDate?.().toISOString() ?? new Date().toISOString(),
    };
  }

  async getMessages(chatId: number, limit: number) {
    const snapshot = await firestore
      .collection('chats').doc(String(chatId)).collection('messages')
      .orderBy('timestamp', 'desc')
      .limit(limit)
      .get();

    return snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        chatId,
        senderId: data.senderId,
        text: data.deleted ? 'This message was deleted' : data.text,
        timestamp: data.timestamp?.toDate?.().toISOString() ?? null,
        edited: Boolean(data.edited),
        deleted: Boolean(data.deleted),
      };
    }).reverse();
  }

  async markRead(chatId: number, messageId: string, userId: number) {
    const messageRef = firestore.collection('chats').doc(String(chatId)).collection('messages').doc(messageId);
    const message = await messageRef.get();
    if (!message.exists) return null;

    const receiptId = `${messageId}_${userId}`;
    await firestore
      .collection('chats').doc(String(chatId)).collection('readReceipts').doc(receiptId)
      .set({ messageId, userId, readAt: FieldValue.serverTimestamp() }, { merge: true });
    return { messageId, userId, readAt: new Date().toISOString() };
  }

  async updateLastSeen(chatId: number, userId: number, messageId: string) {
    const message = await firestore.collection('chats').doc(String(chatId)).collection('messages').doc(messageId).get();
    if (!message.exists) return null;

    await firestore
      .collection('chats').doc(String(chatId)).collection('lastSeen').doc(String(userId))
      .set({ userId, messageId, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return { chatId, userId, messageId };
  }

  async editMessage(chatId: number, messageId: string, senderId: number, text: string) {
    const reference = firestore.collection('chats').doc(String(chatId)).collection('messages').doc(messageId);
    const snapshot = await reference.get();
    const data = snapshot.data();
    if (!snapshot.exists || !data) return null;
    if (data.senderId !== senderId || data.deleted) return null;

    await reference.update({ text, edited: true, editedAt: FieldValue.serverTimestamp() });
    return {
      id: messageId,
      chatId,
      senderId,
      text,
      timestamp: data.timestamp?.toDate?.().toISOString() ?? null,
      edited: true,
      deleted: false,
    };
  }

  async deleteMessage(chatId: number, messageId: string, senderId: number) {
    const reference = firestore.collection('chats').doc(String(chatId)).collection('messages').doc(messageId);
    const snapshot = await reference.get();
    const data = snapshot.data();
    if (!snapshot.exists || !data) return false;
    if (data.senderId !== senderId) return false;

    await reference.update({ deleted: true, deletedAt: FieldValue.serverTimestamp() });
    return true;
  }

  async listUserChats(userId: number) {
    const memberships = await ChatMember.findAll({ where: { userId } });
    const chatIds = memberships.map((membership) => membership.chatId);
    if (!chatIds.length) return [];

    const chats = await Chat.findAll({ where: { id: { [Op.in]: chatIds } }, order: [['updatedAt', 'DESC']] });
    const result = [];

    for (const chat of chats) {
      const members = await ChatMember.findAll({ attributes: ['userId'], where: { chatId: chat.id } });
      result.push({
        chatId: chat.id,
        type: chat.type,
        name: chat.name,
        memberIds: members.map((member) => member.userId),
        updatedAt: chat.updatedAt,
      });
    }

    return result;
  }
}

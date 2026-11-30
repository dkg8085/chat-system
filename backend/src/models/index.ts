import { sequelize } from '../config/database';
import { User } from './User';
import { Chat } from './Chat';
import { ChatMember } from './ChatMember';

User.belongsToMany(Chat, { through: ChatMember, foreignKey: 'userId', otherKey: 'chatId' });
Chat.belongsToMany(User, { through: ChatMember, foreignKey: 'chatId', otherKey: 'userId' });
User.hasMany(ChatMember, { foreignKey: 'userId' });
ChatMember.belongsTo(User, { foreignKey: 'userId' });
ChatMember.belongsTo(Chat, { foreignKey: 'chatId' });

export const initializeDatabase = async () => {
  await sequelize.authenticate();
  await sequelize.sync({ alter: process.env.NODE_ENV !== 'production' });
};

export { sequelize, User, Chat, ChatMember };

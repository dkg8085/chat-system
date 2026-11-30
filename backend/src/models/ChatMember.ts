import { DataTypes, Model } from 'sequelize';
import { sequelize } from '../config/database';

export class ChatMember extends Model {
  declare chatId: number;
  declare userId: number;
}

ChatMember.init(
  {
    chatId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, primaryKey: true },
    userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, primaryKey: true },
  },
  { sequelize, tableName: 'chat_members', underscored: true, timestamps: true },
);

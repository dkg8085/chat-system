import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

interface ChatAttributes {
  id: number;
  type: 'direct' | 'group';
  name: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

type ChatCreationAttributes = Optional<ChatAttributes, 'id' | 'name' | 'createdAt' | 'updatedAt'>;

export class Chat extends Model<ChatAttributes, ChatCreationAttributes> implements ChatAttributes {
  declare id: number;
  declare type: 'direct' | 'group';
  declare name: string | null;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Chat.init(
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    type: { type: DataTypes.ENUM('direct', 'group'), allowNull: false, defaultValue: 'direct' },
    name: { type: DataTypes.STRING(150), allowNull: true },
  },
  { sequelize, tableName: 'chats', underscored: true },
);

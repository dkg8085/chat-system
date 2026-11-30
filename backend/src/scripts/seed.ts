import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import { initializeDatabase, User, Chat, ChatMember } from '../models';
import { env } from '../config/env';

async function seed() {
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
  });

  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${env.db.name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  await connection.end();

  await initializeDatabase();

  const passwordHash = await bcrypt.hash('password123', 12);
  const [dinesh] = await User.findOrCreate({
    where: { email: 'dinesh@example.com' },
    defaults: { name: 'Dinesh', email: 'dinesh@example.com', passwordHash },
  });
  const [rahul] = await User.findOrCreate({
    where: { email: 'rahul@example.com' },
    defaults: { name: 'Rahul', email: 'rahul@example.com', passwordHash },
  });

  const chat = await Chat.findOrCreate({
    where: { type: 'direct', name: null },
  });

  await ChatMember.findOrCreate({ where: { chatId: chat[0].id, userId: dinesh.id } });
  await ChatMember.findOrCreate({ where: { chatId: chat[0].id, userId: rahul.id } });

  console.log('Database seeded successfully');
  console.log({
    dinesh: dinesh.id,
    rahul: rahul.id,
    chatId: chat[0].id,
    password: 'password123',
  });
  process.exit(0);
}

seed().catch((error) => {
  console.error('Seeding failed:', error);
  process.exit(1);
});

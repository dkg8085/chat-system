import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is missing. Copy .env.example to .env and add your value.`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 5000),
  clientUrl: process.env.CLIENT_URL ?? 'http://localhost:5173',
  clientOrigins: [...new Set([
    process.env.CLIENT_URL ?? 'http://localhost:5173',
    (process.env.CLIENT_URL ?? 'http://localhost:5173').replace('localhost', '127.0.0.1'),
    (process.env.CLIENT_URL ?? 'http://localhost:5173').replace('127.0.0.1', 'localhost'),
  ])],
  jwtSecret: required('JWT_SECRET'),
  db: {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 3306),
    name: process.env.DB_NAME ?? 'chat_app',
    user: process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
  },
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  },
};

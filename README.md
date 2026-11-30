# Real-Time Chat Assessment

Full-stack chat application using React, Node.js/Express/TypeScript, MySQL/Sequelize, Firebase Firestore, JWT, and Socket.IO.

## Structure

- `frontend/` — React + TypeScript UI
- `backend/src/models` — Sequelize relational models
- `backend/src/routes` — HTTP route definitions
- `backend/src/controllers` — request validation and responses
- `backend/src/services` — MySQL and Firestore business logic
- `backend/src/middleware` — JWT authentication and chat authorization
- `backend/src/config` — MySQL and Firebase configuration

## Prerequisites

- Node.js 20+
- MySQL 8+
- Firebase project with Firestore enabled
- Firebase service-account credentials

## 1. Configure MySQL

Create a database:

```sql
CREATE DATABASE chat_app;
```

Copy `backend/.env.example` to `backend/.env` and set database credentials.

## 2. Configure Firebase

In Firebase Console:

1. Open Project settings → Service accounts.
2. Generate a new private key.
3. Put `project_id`, `client_email`, and `private_key` into `backend/.env`.
4. Firestore will create collections automatically on first use.

## 3. Install and run

### Backend

```powershell
cd backend
npm install
npm run dev
```

The API runs at `http://localhost:5000`.

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

The UI runs at `http://localhost:5173`.
It calls the backend at `http://localhost:5000` by default; set `VITE_API_URL`
in the frontend environment if the backend uses a different address.

## Main APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Register a user |
| POST | `/auth/login` | Obtain JWT |
| GET | `/user/directory` | List other users available to start a chat with |
| POST | `/chat/create` | Create/get a direct chat |
| POST | `/chat/:chatId/message/send` | Send a Firestore message |
| GET | `/chat/:chatId/messages?limit=50` | Get ordered messages |
| POST | `/chat/:chatId/message/:messageId/read` | Record a read receipt |
| POST | `/chat/:chatId/lastseen` | Update a user's last-seen message |
| GET | `/user/:userId/chats` | List a user's relational chats |

Include `Authorization: Bearer <token>` for protected endpoints.

## Postman collection

Import [Chat Backend API.postman_collection.json](./Chat%20Backend%20API.postman_collection.json)
into Postman. Run **Login - User A** and **Login - User B** first; the collection
saves both tokens and user IDs automatically. Its defaults use the accounts from
`npm run seed`; update the collection variables if you use different accounts.
Then run the requests in **Required Chat APIs** and **Bonus APIs**.

## Firebase data layout

- `chats/{chatId}/messages/{messageId}` — message text, sender, timestamp
- `chats/{chatId}/readReceipts/{messageId_userId}` — read receipts
- `chats/{chatId}/lastSeen/{userId}` — last-seen message

Configure Firebase service-account values for persistent message, receipt, and
last-seen storage. In local development only, if no Firebase credentials are set,
the backend logs a warning and uses in-memory storage so login and basic testing
can run; that chat data is lost when the backend restarts. Production startup
still requires valid Firebase credentials.

## Recommended next steps

1. Register two accounts in separate browsers or in one browser using logout.
2. Open the user selector in the sidebar and choose someone to chat with.
4. Send messages and verify live Socket.IO updates.
5. Add Firebase emulator support for isolated local testing.

## Seed two test users

To quickly test the application, you can seed the database with two test users. Run the following command in the `backend` directory:

```powershell
cd backend
npm run seed
```

This will create two users with the following credentials:

- User 1: `dinesh@example.com` / `password123`
- User 2: `rahul@example.com` / `password123`

You can use these accounts to log in and test the chat functionality.

## Bonus endpoints

- `POST /chat/group/create` — Create a group with `{ "name": "...", "memberIds": [1, 2] }`.
- `PATCH /chat/:chatId/message/:messageId` — Edit a message sent by the authenticated user.
- `DELETE /chat/:chatId/message/:messageId` — Soft-delete a message sent by the authenticated user.

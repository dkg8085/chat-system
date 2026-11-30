import * as admin from 'firebase-admin';
import { env } from './env';
import { memoryFieldValue, memoryFirestore } from './memoryFirestore';

const { projectId, clientEmail, privateKey } = env.firebase;
const hasCredentials = Boolean(projectId?.trim() && clientEmail?.trim() && privateKey?.trim());
const hasPartialCredentials = Boolean(projectId?.trim() || clientEmail?.trim() || (privateKey?.trim() && !privateKey.includes('replace-me')));

let firestore: FirebaseFirestore.Firestore;
let FieldValue: typeof admin.firestore.FieldValue;

if (hasCredentials) {
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
    });
  }
  firestore = admin.firestore();
  FieldValue = admin.firestore.FieldValue;
} else if (process.env.NODE_ENV === 'production' || hasPartialCredentials) {
  throw new Error('Firebase credentials are incomplete. Configure FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.');
} else {
  console.warn('[firebase] Credentials are not configured; using in-memory Firestore for development. Data will be lost on restart.');
  firestore = memoryFirestore as unknown as FirebaseFirestore.Firestore;
  FieldValue = memoryFieldValue as unknown as typeof admin.firestore.FieldValue;
}

export { firestore, FieldValue };

import "server-only";

import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";

export function getFirebaseMessaging() {
  if (getApps().length === 0) {
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error("Firebase Admin service account is not configured.");
    }

    try {
      initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
    } catch {
      throw new Error("Firebase Admin could not initialize. Check the service account credentials.");
    }
  }

  return getMessaging();
}

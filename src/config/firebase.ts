import { env, hasFirebaseWebConfig } from '@/config/env';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

/**
 * Validated public Firebase Web App configuration for Option A (Hybrid) deployment.
 * Returns null until VITE_FIREBASE_* values are configured in .env.local.
 *
 * When ready to connect live Firebase Auth & Storage in the browser:
 *   1. npm install firebase
 *   2. Initialize via initializeApp(getFirebaseWebConfig()!)
 *   3. Never store privileged service-account keys in VITE_* variables.
 */
export function getFirebaseWebConfig(): FirebaseWebConfig | null {
  if (!hasFirebaseWebConfig) return null;
  return {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  };
}

export const FIREBASE_REGION = 'asia-south1' as const;

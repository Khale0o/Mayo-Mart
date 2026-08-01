import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, type Functions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

const useEmulators = process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATORS === 'true';
if (process.env.NODE_ENV === 'production' && useEmulators) {
  throw new Error('Firebase emulators cannot be enabled in production');
}

interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  firestore: Firestore;
  functions: Functions;
}

declare global {
  // eslint-disable-next-line no-var
  var __mayoFirebaseEmulatorsConnected: boolean | undefined;
}

function requirePublicConfig(): void {
  for (const [key, value] of Object.entries(firebaseConfig)) {
    if (key === 'measurementId') continue;
    if (!value) throw new Error(`Missing public Firebase configuration: ${key}`);
  }
}

export function getFirebaseServices(): FirebaseServices {
  requirePublicConfig();
  const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  const auth = getAuth(app);
  let firestore: Firestore;
  try {
    firestore = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    firestore = getFirestore(app);
  }
  const functions = getFunctions(
    app,
    process.env.NEXT_PUBLIC_FIREBASE_FUNCTIONS_REGION ?? 'us-central1',
  );

  if (useEmulators && !globalThis.__mayoFirebaseEmulatorsConnected) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(firestore, '127.0.0.1', 8082);
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
    globalThis.__mayoFirebaseEmulatorsConnected = true;
  }

  return { app, auth, firestore, functions };
}

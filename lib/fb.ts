"use client";
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getFirestore, initializeFirestore, memoryLocalCache, persistentLocalCache,
  persistentMultipleTabManager, type Firestore, type FirestoreSettings,
} from "firebase/firestore";
import type { User } from "firebase/auth";

const cfg = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "sayonara-sales",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
};

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let authReady: Promise<User> | null = null;

function appOrThrow(): FirebaseApp {
  if (!(cfg.apiKey && cfg.projectId && cfg.appId)) throw new Error("NEXT_PUBLIC_FIREBASE_* が未設定です");
  if (!app) app = getApps()[0] || initializeApp(cfg);
  return app;
}

/**
 * iOS Safari / WebKit / LINE in-app: WebChannel `useFetchStreams` (SDK default)
 * can stall ~30s before falling back. The public typings omit the flag, but
 * the SDK honors it. Long-polling auto-detect stays on (SDK default since 9.22).
 * Never call getFirestore() before initializeFirestore() with these settings.
 */
type DbSettings = FirestoreSettings & { useFetchStreams?: boolean };
const transport: DbSettings = {
  useFetchStreams: false,
  experimentalAutoDetectLongPolling: true,
};

/** Multi-tab IndexedDB when possible; memory if persistence can't start. */
export function getDb(): Firestore {
  if (db) return db;
  const a = appOrThrow();
  try {
    db = initializeFirestore(a, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      ...transport,
    });
  } catch {
    try {
      db = initializeFirestore(a, { localCache: memoryLocalCache(), ...transport });
    } catch {
      // Already initialized (HMR). Reuse — getFirestore() on a fresh app would
      // skip the transport settings above.
      db = getFirestore(a);
    }
  }
  return db;
}

/** Soft path: anonymous Firebase Auth (UID owns shops). Display name stays Jimoty localStorage. */
export function ensureAuth(): Promise<User> {
  if (authReady) return authReady;
  authReady = (async () => {
    const { getAuth, onAuthStateChanged, signInAnonymously } = await import("firebase/auth");
    const auth = getAuth(appOrThrow());
    return new Promise<User>((resolve, reject) => {
      const unsub = onAuthStateChanged(auth, async (u) => {
        unsub();
        try {
          const user = u ?? (await signInAnonymously(auth)).user;
          await user.getIdToken();
          resolve(user);
        } catch (e) { authReady = null; reject(e); }
      }, (e) => { authReady = null; reject(e); });
    });
  })();
  return authReady;
}

/** Stamp soft contact onto Auth displayName → rules see request.auth.token.name. */
export async function syncBuyerAuthLabel(label: string) {
  const name = label.trim();
  if (!name) return ensureAuth();
  const user = await ensureAuth();
  if (user.displayName === name) return user;
  const { updateProfile } = await import("firebase/auth");
  await updateProfile(user, { displayName: name });
  await user.getIdToken(true);
  return user;
}

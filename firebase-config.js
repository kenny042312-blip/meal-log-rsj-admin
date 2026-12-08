/**
 * Shared Cloud Sync Configuration (Firebase Firestore — Free Spark Plan)
 *
 * When published on GitHub Pages, paste your free Firebase Web App config below
 * so every Rugby School Japan student you send the link to can upload meal photos,
 * add 1-5 star ratings, and post auto-filtered comments in real time across devices!
 *
 * Leave these strings empty for local preview mode (uses local Express server).
 */
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDu20sdWF06pZ3DeDiUAjMMEkpXsUjs0HQ',
  authDomain: 'rsj-meal-log-e52e1.firebaseapp.com',
  projectId: 'rsj-meal-log-e52e1',
  storageBucket: 'rsj-meal-log-e52e1.firebasestorage.app',
  messagingSenderId: '117192593765',
  appId: '1:117192593765:web:c4739a6e58d99d524d118c',
};

export function isFirebaseConfigured() {
  return Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.appId);
}

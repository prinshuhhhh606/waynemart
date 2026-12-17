const admin = require('firebase-admin');
const env = require('./env');

let initialized = false;

function getFirebaseMessaging() {
  if (!env.firebaseServiceAccount) {
    return null;
  }
  if (!initialized) {
    try {
      const credentials = env.firebaseServiceAccount.trim().startsWith('{')
        ? JSON.parse(env.firebaseServiceAccount)
        : require(env.firebaseServiceAccount);
      admin.initializeApp({
        credential: admin.credential.cert(credentials),
      });
      initialized = true;
    } catch (err) {
      console.warn('[Firebase] Initialization skipped:', err.message);
      return null;
    }
  }
  return admin.messaging();
}

module.exports = {
  getFirebaseMessaging,
};

import 'server-only';

import { applicationDefault, cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const ADMIN_APP_NAME = 'medef-erp-admin';
const projectId = process.env.GOOGLE_CLOUD_PROJECT
  || process.env.GCLOUD_PROJECT
  || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  || 'retim-takip';

const getAdminCredential = () => {
  const serviceAccountJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!serviceAccountJson) return applicationDefault();

  try {
    const serviceAccount = JSON.parse(serviceAccountJson) as {
      project_id?: unknown;
      client_email?: unknown;
      private_key?: unknown;
    };

    if (
      typeof serviceAccount.project_id === 'string'
      && typeof serviceAccount.client_email === 'string'
      && typeof serviceAccount.private_key === 'string'
    ) {
      return cert({
        projectId: serviceAccount.project_id,
        clientEmail: serviceAccount.client_email,
        privateKey: serviceAccount.private_key,
      });
    }
  } catch {
    console.error('Firebase Admin servis hesabı yapılandırması okunamadı.');
  }

  return applicationDefault();
};

const adminApp = getApps().some(app => app.name === ADMIN_APP_NAME)
  ? getApp(ADMIN_APP_NAME)
  : initializeApp({
      credential: getAdminCredential(),
      projectId,
    }, ADMIN_APP_NAME);

export const adminAuth = getAuth(adminApp);
export const adminDb = getFirestore(adminApp);

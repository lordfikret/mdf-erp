
'use server';
/**
 * @fileOverview A Genkit flow to securely retrieve a user's email by their login ID.
 */
import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { getFirestore } from 'firebase-admin/firestore';
import { initializeApp, getApps, App } from 'firebase-admin/app';

// Define the input schema for the flow
const LoginIdInputSchema = z.string();

// Define the output schema for the flow
const UserEmailOutputSchema = z.string();

// Initialize Firebase Admin SDK if not already initialized
let adminApp: App;
if (!getApps().length) {
  adminApp = initializeApp();
} else {
  adminApp = getApps()[0];
}

const db = getFirestore(adminApp);

/**
 * A server-side flow that finds a user by their loginId and returns their email.
 * This flow runs with admin privileges and bypasses Firestore security rules.
 */
const getUserByLoginIdFlow = ai.defineFlow(
  {
    name: 'getUserByLoginIdFlow',
    inputSchema: LoginIdInputSchema,
    outputSchema: UserEmailOutputSchema,
  },
  async (loginId) => {
    const usersRef = db.collection('users');
    const snapshot = await usersRef.where('loginId', '==', loginId).limit(1).get();

    if (snapshot.empty) {
      throw new Error('Kullanıcı bulunamadı.');
    }

    const userDoc = snapshot.docs[0];
    const userData = userDoc.data();
    
    return userData.email;
  }
);

// Expor an async wrapper function that calls the flow
export async function getUserByLoginId(loginId: string): Promise<string> {
    return await getUserByLoginIdFlow(loginId);
}

'use server';
/**
 * @fileOverview A server-side flow to securely fetch a user by their loginId.
 * This flow uses firebase-admin to bypass security rules, which is necessary
 * because we need to query the users collection before a user is authenticated.
 */
import 'server-only';
import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { getApps, initializeApp, getApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { type User } from '@/lib/data';

// Schema for the flow input
const GetUserInputSchema = z.object({
  loginId: z.string().describe('The login ID of the user to fetch.'),
});
export type GetUserInput = z.infer<typeof GetUserInputSchema>;

// Ensure Firebase Admin is initialized only once
let adminApp: App;
let db: Firestore;

if (getApps().length === 0) {
  adminApp = initializeApp();
} else {
  adminApp = getApps()[0];
}
db = getFirestore(adminApp);


/**
 * A wrapper function that can be called from client-side components (Server Actions).
 * It executes the Genkit flow.
 * @param input The user's login ID.
 * @returns The full user profile object if found, otherwise null.
 */
export async function getUserByLoginId(input: GetUserInput): Promise<User | null> {
  return getUserByLoginIdFlow(input);
}


/**
 * The main Genkit flow definition.
 * This function is executed on the server.
 */
const getUserByLoginIdFlow = ai.defineFlow(
  {
    name: 'getUserByLoginIdFlow',
    inputSchema: GetUserInputSchema,
    outputSchema: z.nullable(z.any()), // We return a plain object or null
  },
  async (input) => {
    const usersRef = db.collection('users');
    const snapshot = await usersRef.where('loginId', '==', input.loginId).limit(1).get();

    if (snapshot.empty) {
      console.log('No matching user found for loginId:', input.loginId);
      return null;
    }

    const userDoc = snapshot.docs[0];
    const userData = { id: userDoc.id, ...userDoc.data() } as User;
    console.log('User found:', userData.name);
    return userData;
  }
);

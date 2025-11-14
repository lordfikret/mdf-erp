'use server';
/**
 * @fileOverview A flow to retrieve a user's email by their loginId.
 * This is a server-side-only flow to securely query the users collection.
 */
import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { getFirestore } from 'firebase-admin/firestore';
import { initializeApp, getApps, App } from 'firebase-admin/app';
import { User } from '@/lib/data';

// Define the input schema for the flow
const GetUserInputSchema = z.object({
  loginId: z.string().describe('The loginId to search for.'),
});

// Define the output schema for the flow
const GetUserOutputSchema = z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    avatar: z.string(),
    fallback: z.string(),
    role: z.string(),
    lastLogin: z.string(),
    assignedMachines: z.array(z.string()),
    loginId: z.string().optional(),
}).nullable();

let adminApp: App;
if (!getApps().length) {
  // no-op
} else {
  adminApp = getApps()[0];
}

async function getDb() {
  return getFirestore(adminApp);
}

// Export the main function that will be called from the client
export async function getUserByLoginId(loginId: string): Promise<z.infer<typeof GetUserOutputSchema>> {
  return getUserByLoginIdFlow({ loginId });
}

// Define the Genkit flow
const getUserByLoginIdFlow = ai.defineFlow(
  {
    name: 'getUserByLoginIdFlow',
    inputSchema: GetUserInputSchema,
    outputSchema: GetUserOutputSchema,
  },
  async (input) => {
    const db = await getDb();
    const usersRef = db.collection('users');
    const snapshot = await usersRef.where('loginId', '==', input.loginId).limit(1).get();

    if (snapshot.empty) {
      console.log('No matching user found for loginId:', input.loginId);
      return null;
    }

    const userDoc = snapshot.docs[0];
    const userData = userDoc.data() as User;
    
    // Return the full user profile (excluding sensitive data if any)
    return {
        id: userDoc.id,
        name: userData.name,
        email: userData.email,
        avatar: userData.avatar,
        fallback: userData.fallback,
        role: userData.role,
        lastLogin: userData.lastLogin,
        assignedMachines: userData.assignedMachines || [],
        loginId: userData.loginId,
    };
  }
);

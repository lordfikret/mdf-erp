
'use server';
/**
 * @fileOverview A server-side flow to securely fetch a user by their login ID.
 *
 * - getUserByLoginId - A function that takes a loginId and returns the corresponding user profile.
 * - GetUserByLoginIdInput - The input type for the getUserByLoginId function.
 * - GetUserByLoginIdOutput - The return type for the getUserByLoginId function.
 */
import 'server-only';
import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { User } from '@/lib/data';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

// Initialize Firebase Admin SDK
if (getApps().length === 0) {
  initializeApp();
}
const db = getFirestore();

const GetUserByLoginIdInputSchema = z.object({
  loginId: z.string().describe('The login ID of the user to fetch.'),
});

// We can't use the User type from data.ts directly because it's a client-side type.
// We'll define a schema that matches the User structure.
const UserProfileSchema = z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    avatar: z.string(),
    fallback: z.string(),
    role: z.string(),
    lastLogin: z.string(),
    assignedMachines: z.array(z.string()),
    lastReadAnnouncementsTimestamp: z.string().optional(),
    reportConfigs: z.record(z.any()).optional(),
    loginId: z.string().optional(),
});

export type GetUserByLoginIdInput = z.infer<typeof GetUserByLoginIdInputSchema>;
export type GetUserByLoginIdOutput = z.infer<typeof UserProfileSchema> | null;

export async function getUserByLoginId(input: GetUserByLoginIdInput): Promise<GetUserByLoginIdOutput> {
  return getUserByLoginIdFlow(input);
}

const getUserByLoginIdFlow = ai.defineFlow(
  {
    name: 'getUserByLoginIdFlow',
    inputSchema: GetUserByLoginIdInputSchema,
    outputSchema: UserProfileSchema.nullable(),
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
    
    console.log('Found user:', userData.name);

    return userData;
  }
);

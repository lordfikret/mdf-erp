import 'server-only';
import type { Firestore } from 'firebase-admin/firestore';

export type GlobalNotificationMuteState = {
  muted: boolean;
  mutedAt: string | null;
  mutedBy: string | null;
  mutedByName: string | null;
  expiresAt: string | null;
};

const DOC_COLLECTION = 'systemSettings';
const DOC_ID = 'notificationMute';
const CACHE_TTL_MS = 5000;

let cachedState: { value: GlobalNotificationMuteState; fetchedAt: number } | null = null;

export function invalidateGlobalMuteCache() {
  cachedState = null;
}

function normalizeState(raw?: FirebaseFirestore.DocumentData): GlobalNotificationMuteState {
  if (!raw || raw.muted !== true) {
    return { muted: false, mutedAt: null, mutedBy: null, mutedByName: null, expiresAt: null };
  }
  const expiresAt = typeof raw.expiresAt === 'string' && raw.expiresAt ? raw.expiresAt : null;
  if (expiresAt) {
    const ts = Date.parse(expiresAt);
    if (!Number.isFinite(ts) || ts <= Date.now()) {
      return { muted: false, mutedAt: null, mutedBy: null, mutedByName: null, expiresAt: null };
    }
  }
  return {
    muted: true,
    mutedAt: typeof raw.mutedAt === 'string' ? raw.mutedAt : null,
    mutedBy: typeof raw.mutedBy === 'string' ? raw.mutedBy : null,
    mutedByName: typeof raw.mutedByName === 'string' ? raw.mutedByName : null,
    expiresAt,
  };
}

export async function getGlobalNotificationMuteState(db?: Firestore, bypassCache = false): Promise<GlobalNotificationMuteState> {
  if (!bypassCache && cachedState && Date.now() - cachedState.fetchedAt < CACHE_TTL_MS) {
    const state = cachedState.value;
    if (state.muted && state.expiresAt && Date.parse(state.expiresAt) <= Date.now()) {
      cachedState = null;
    } else {
      return state;
    }
  }
  try {
    const database = db || (await import('./push-server')).pushDatabase();
    const snap = await database.collection(DOC_COLLECTION).doc(DOC_ID).get();
    const state = normalizeState(snap.data());
    cachedState = { value: state, fetchedAt: Date.now() };
    return state;
  } catch {
    return { muted: false, mutedAt: null, mutedBy: null, mutedByName: null, expiresAt: null };
  }
}

export async function isNotificationsGloballyMuted(db?: Firestore): Promise<boolean> {
  const state = await getGlobalNotificationMuteState(db);
  return state.muted;
}

export async function setGlobalNotificationMuteState(
  db: Firestore,
  input: { muted: boolean; durationMinutes?: number | null; actorEmail: string; actorName: string },
): Promise<GlobalNotificationMuteState> {
  const now = new Date();
  let next: GlobalNotificationMuteState;
  if (!input.muted) {
    next = { muted: false, mutedAt: null, mutedBy: null, mutedByName: null, expiresAt: null };
  } else {
    const mins = typeof input.durationMinutes === 'number' && Number.isFinite(input.durationMinutes) && input.durationMinutes > 0
      ? Math.min(24 * 60, Math.round(input.durationMinutes))
      : null;
    next = {
      muted: true,
      mutedAt: now.toISOString(),
      mutedBy: input.actorEmail,
      mutedByName: input.actorName || input.actorEmail,
      expiresAt: mins ? new Date(now.getTime() + mins * 60_000).toISOString() : null,
    };
  }
  await db.collection(DOC_COLLECTION).doc(DOC_ID).set(next, { merge: true });
  cachedState = { value: next, fetchedAt: Date.now() };
  return next;
}

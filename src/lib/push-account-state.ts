/** A profile fetch timeout is not a sign-out. This only observes existing sessions. */
export function pushAccountOwner(profile: { id: string; email: string } | null | undefined, loading: boolean, session: { ready: boolean; email: string | null }): string | null | undefined {
  if (!session.ready || loading) return undefined;
  if (profile) return session.email && session.email.toLowerCase() !== profile.email.toLowerCase() ? undefined : profile.id;
  return session.email ? undefined : null;
}

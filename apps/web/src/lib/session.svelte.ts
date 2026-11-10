import type { PartySummary, PublicUser, SkillInfo, WorldInfo } from '@game/shared';
import { api, ApiError } from './api.ts';

/** Who is logged in and what they are playing. Shared by every screen. */
export const session = $state<{
  status: 'loading' | 'anon' | 'ready';
  user: PublicUser | null;
  party: PartySummary | null;
  world: WorldInfo | null;
  skills: SkillInfo[];
}>({ status: 'loading', user: null, party: null, world: null, skills: [] });

async function loadGame() {
  session.world ??= await api.world();
  if (session.skills.length === 0) session.skills = (await api.skills()).skills;
}

/** Called once at startup: restores the session from the cookie if there is one. */
export async function boot() {
  try {
    const { user } = await api.me();
    session.user = user;
    await loadGame();
    session.status = 'ready';
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      session.status = 'anon';
      return;
    }
    throw err;
  }
}

export async function signedIn(user: PublicUser) {
  session.user = user;
  await loadGame();
  session.status = 'ready';
}

/** Re-reads the open save. */
export async function refreshParty() {
  if (session.party) session.party = (await api.party(session.party.id)).party;
}

/** Opens a save: from now on every screen works on this party. */
export async function openParty(id: string) {
  session.party = (await api.party(id)).party;
}

export async function logout() {
  await api.logout().catch(() => undefined);
  session.user = null;
  session.party = null;
  session.status = 'anon';
}

/**
 * Runs a management call, stores the fresh party it answers with, and returns an error message
 * (or '' on success) for the screen to show.
 */
export async function manage(call: () => Promise<{ party: PartySummary }>): Promise<string> {
  try {
    session.party = (await call()).party;
    return '';
  } catch (err) {
    return err instanceof ApiError ? err.message : 'Something went wrong.';
  }
}

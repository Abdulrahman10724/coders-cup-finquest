/**
 * Browser storage belongs to one team at a time.
 *
 * Rounds keep progress flags and game state in localStorage/sessionStorage. When a
 * different team logs in on the same browser (shared laptops, testing), that state
 * must not carry over: a fresh team would otherwise see Round 1 as completed or
 * inherit another team's Round 2/3 progress. The server stays the source of truth.
 */
export const STORAGE_OWNER_KEY = "finquest-storage-team-id";

const KEPT_KEYS = new Set([
  STORAGE_OWNER_KEY,
  "finquest-remembered-team-id", // "remember me" on the login form
  "finquest-welcome-deadline", // set by the login that just happened
]);

function clearExceptKept(storage: Storage) {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key && !KEPT_KEYS.has(key) && !key.startsWith("sb-")) keys.push(key);
  }
  keys.forEach((key) => storage.removeItem(key));
}

/** Returns true when state left by another team was cleared. */
export function claimBrowserStorageForTeam(teamId: string | null | undefined): boolean {
  if (!teamId || typeof window === "undefined") return false;
  try {
    if (window.localStorage.getItem(STORAGE_OWNER_KEY) === teamId) return false;
    clearExceptKept(window.localStorage);
    clearExceptKept(window.sessionStorage);
    window.localStorage.setItem(STORAGE_OWNER_KEY, teamId);
    return true;
  } catch {
    return false;
  }
}

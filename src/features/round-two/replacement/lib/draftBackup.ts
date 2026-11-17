import type { GameState } from "../types/gameState";

/**
 * Per-device safety net for the Round 2 workspace. The server draft stays the
 * source of truth; this copy only restores edits that had not reached the
 * server yet when the page was reloaded or closed. Scoped by draft id, so a
 * different team or scenario never sees it.
 */
export interface DraftBackup {
  baseRevision: number;
  dirty: boolean;
  savedAt: number;
  state: GameState;
}

const key = (draftId: string) => `finquest:round2:draft-backup:${draftId}`;

export function readDraftBackup(draftId: string): DraftBackup | null {
  try {
    const raw = window.localStorage.getItem(key(draftId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DraftBackup;
    if (!parsed || typeof parsed.baseRevision !== "number" || !parsed.state) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeDraftBackup(draftId: string, backup: Omit<DraftBackup, "savedAt">): void {
  try {
    window.localStorage.setItem(key(draftId), JSON.stringify({ ...backup, savedAt: Date.now() }));
  } catch {
    /* storage full or blocked: the server draft remains authoritative */
  }
}

export function clearDraftBackup(draftId: string): void {
  try {
    window.localStorage.removeItem(key(draftId));
  } catch {
    /* ignore */
  }
}

/** Use the local copy only when it holds edits made on top of the server's current revision. */
export function shouldRestoreBackup(backup: DraftBackup | null, serverRevision: number): backup is DraftBackup {
  return Boolean(backup && backup.dirty && backup.baseRevision === serverRevision);
}

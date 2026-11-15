import { useCallback, useEffect, useState } from 'react';
import { AUCTION_LOTS } from '../data/auctionLots';
import type { InvestigationFolderId } from '../data/assetInvestigations';

export const INVESTIGATION_STATE_STORAGE_KEY = 'r3_investigation_state';
const INVESTIGATION_STATE_CHANGE_EVENT = 'r3_investigation_state_changed';

export const MAX_INVESTIGATION_CREDITS = 10;
export const MAX_NOTE_LENGTH = 140;

const VALID_LOT_SLUGS = new Set(AUCTION_LOTS.map((l) => l.slug));
const VALID_FOLDER_IDS = new Set<string>(['ownership', 'market', 'financial']);

export interface PersistedInvestigationState {
  creditsRemaining: number;
  unsealed: Record<string, string[]>;
  notes: Record<string, string>;
}

const DEFAULT_INVESTIGATION_STATE: PersistedInvestigationState = {
  creditsRemaining: MAX_INVESTIGATION_CREDITS,
  unsealed: {},
  notes: {},
};

/**
 * Safely reads "r3_investigation_state" from localStorage.
 * Malformed or missing storage returns defaults (10 credits, nothing unsealed).
 */
export function readInvestigationState(): PersistedInvestigationState {
  if (typeof window === 'undefined') {
    return {
      creditsRemaining: MAX_INVESTIGATION_CREDITS,
      unsealed: {},
      notes: {},
    };
  }

  try {
    const raw = window.localStorage.getItem(INVESTIGATION_STATE_STORAGE_KEY);
    if (!raw) {
      return {
        creditsRemaining: MAX_INVESTIGATION_CREDITS,
        unsealed: {},
        notes: {},
      };
    }

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        creditsRemaining: MAX_INVESTIGATION_CREDITS,
        unsealed: {},
        notes: {},
      };
    }

    const rec = parsed as Record<string, unknown>;

    // Sanitize unsealed map
    const unsealed: Record<string, string[]> = {};
    let totalUnsealedCount = 0;

    if (rec.unsealed && typeof rec.unsealed === 'object' && !Array.isArray(rec.unsealed)) {
      for (const [slug, folders] of Object.entries(rec.unsealed as Record<string, unknown>)) {
        if (!VALID_LOT_SLUGS.has(slug) || !Array.isArray(folders)) continue;
        const cleanFolders: string[] = [];
        for (const f of folders) {
          if (
            typeof f === 'string' &&
            VALID_FOLDER_IDS.has(f) &&
            !cleanFolders.includes(f) &&
            totalUnsealedCount < MAX_INVESTIGATION_CREDITS
          ) {
            cleanFolders.push(f);
            totalUnsealedCount += 1;
          }
        }
        if (cleanFolders.length > 0) {
          unsealed[slug] = cleanFolders;
        }
      }
    }

    // Sanitize creditsRemaining (clamp 0..10)
    const fallbackCredits = Math.max(0, MAX_INVESTIGATION_CREDITS - totalUnsealedCount);
    let creditsRemaining = fallbackCredits;
    if (typeof rec.creditsRemaining === 'number' && Number.isFinite(rec.creditsRemaining)) {
      creditsRemaining = Math.max(
        0,
        Math.min(MAX_INVESTIGATION_CREDITS, Math.floor(rec.creditsRemaining))
      );
    }

    // Sanitize notes map
    const notes: Record<string, string> = {};
    if (rec.notes && typeof rec.notes === 'object' && !Array.isArray(rec.notes)) {
      for (const [slug, text] of Object.entries(rec.notes as Record<string, unknown>)) {
        if (VALID_LOT_SLUGS.has(slug) && typeof text === 'string') {
          notes[slug] = text.slice(0, MAX_NOTE_LENGTH);
        }
      }
    }

    return {
      creditsRemaining,
      unsealed,
      notes,
    };
  } catch {
    return { ...DEFAULT_INVESTIGATION_STATE, unsealed: {}, notes: {} };
  }
}

/**
 * Writes "r3_investigation_state" to localStorage and broadcasts an update event.
 */
export function writeInvestigationState(next: PersistedInvestigationState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INVESTIGATION_STATE_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(INVESTIGATION_STATE_CHANGE_EVENT));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

/**
 * Unseals a folder for a given lot slug, irreversibly spending 1 credit from the shared pool.
 * Returns true if the folder was newly unsealed.
 */
export function unsealInvestigationFolder(
  lotSlug: string,
  folderId: InvestigationFolderId
): boolean {
  const current = readInvestigationState();
  const lotFolders = current.unsealed[lotSlug] ?? [];

  if (lotFolders.includes(folderId)) {
    return false;
  }
  if (current.creditsRemaining <= 0) {
    return false;
  }

  const nextState: PersistedInvestigationState = {
    ...current,
    creditsRemaining: Math.max(0, current.creditsRemaining - 1),
    unsealed: {
      ...current.unsealed,
      [lotSlug]: [...lotFolders, folderId],
    },
  };

  writeInvestigationState(nextState);
  return true;
}

/**
 * Saves the per-lot note (capped at 140 characters and max 3 lines) into r3_investigation_state.notes.
 */
export function saveInvestigationNote(lotSlug: string, rawNote: string): void {
  const current = readInvestigationState();
  const lines = rawNote.split(/\r?\n/).slice(0, 3);
  const clamped = lines.join('\n').slice(0, MAX_NOTE_LENGTH);

  const nextState: PersistedInvestigationState = {
    ...current,
    notes: {
      ...current.notes,
      [lotSlug]: clamped,
    },
  };

  writeInvestigationState(nextState);
}

/**
 * React hook for subscribing to the shared r3_investigation_state across screens.
 */
export function useInvestigationState() {
  const [state, setState] = useState<PersistedInvestigationState>(() =>
    readInvestigationState()
  );

  useEffect(() => {
    const sync = () => {
      setState(readInvestigationState());
    };
    sync();

    const handleStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === INVESTIGATION_STATE_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(INVESTIGATION_STATE_CHANGE_EVENT, sync);
    window.addEventListener('focus', sync);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(INVESTIGATION_STATE_CHANGE_EVENT, sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

  const unsealFolder = useCallback(
    (lotSlug: string, folderId: InvestigationFolderId) => {
      const ok = unsealInvestigationFolder(lotSlug, folderId);
      setState(readInvestigationState());
      return ok;
    },
    []
  );

  const updateNote = useCallback((lotSlug: string, note: string) => {
    saveInvestigationNote(lotSlug, note);
    setState(readInvestigationState());
  }, []);

  return {
    creditsRemaining: state.creditsRemaining,
    unsealedMap: state.unsealed,
    notesMap: state.notes,
    unsealFolder,
    updateNote,
  };
}

import React, { useEffect, useMemo, useState } from 'react';
import { useFitToViewport } from '../hooks/useFitToViewport';
import {
  ROUND3_DEADLINE_DURATION_MS,
  ROUND3_DEADLINE_TIMESTAMP,
  ROUND3_MENU_BACKGROUNDS,
} from '../constants';
import {
  type Choice,
  type Ending,
  type Episode,
  type Mood,
  type Question,
} from '../data/borrowerEpisodes';
import { writeBorrowerResult } from '../state/borrowerResults';
import { ApiError, episodeApi, type EpisodeView } from '@/lib/api/client';

/** Turn a failed open() into a specific, participant-safe screen message. */
function describeLoadFailure(reason: unknown): { title: string; message: string; retryable: boolean } {
  if (reason instanceof ApiError) {
    if (reason.status === 404) {
      return {
        title: 'Borrower Not Funded',
        message: 'This borrower was not funded by your Round 2 contract, so there is no negotiation to open.',
        retryable: false,
      };
    }
    if (reason.status === 401 || reason.status === 403) {
      return {
        title: 'Round 3 Not Available',
        message: reason.message || 'Your team cannot open Round 3 negotiations right now.',
        retryable: false,
      };
    }
    if (reason.status === 0 || reason.status === 408 || reason.status >= 500) {
      return { title: 'Connection Problem', message: reason.message, retryable: true };
    }
    return { title: 'Negotiation Unavailable', message: reason.message, retryable: true };
  }
  return { title: 'Negotiation Unavailable', message: 'The negotiation could not be opened.', retryable: true };
}

/** Message for a failed action; the conversation stays on screen. */
function describeActionFailure(reason: unknown, fallback: string): string {
  if (reason instanceof ApiError) {
    if (reason.code === 'TREASURY_SESSION_MISSING') return reason.message;
    if (reason.status === 409) return `${reason.message} The negotiation has been refreshed from the bank's records.`;
    if (reason.status === 0 || reason.status === 408) {
      return `${reason.message} The negotiation was refreshed so nothing is sent twice; check the latest state before trying again.`;
    }
    return reason.message || fallback;
  }
  return fallback;
}

const DEADLINE_STORAGE_KEY = 'gringotts_r3_game_menu_deadline_v2';

function galleonsLabel(amount: string | number | null | undefined): string {
  const value = typeof amount === 'number' ? amount : Number(amount ?? 0);
  if (!Number.isFinite(value)) return '0 G';
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 4 })} G`;
}

function viewToEpisode(view: EpisodeView): Episode {
  const settled = view.current_state === 'SETTLED' && view.settlement;
  const recovered = settled ? Number(view.settlement?.recovered_amount ?? 0) : 0;
  return {
    slug: view.borrower_id,
    startBeat: 'live',
    beats: {
      live: {
        id: 'live',
        speaker: 'borrower' as const,
        mood: view.dialogue.mood,
        text: view.dialogue.text,
        choices: settled
          ? undefined
          : view.options.map((option) => ({
              id: option.id,
              text: option.text,
              next: 'live',
            })),
        ending: settled ? 'settled' : undefined,
      },
    },
    endings: {
      settled: {
        id: 'settled',
        type: 'middle' as const,
        immediateCash: recovered,
        futureCommitted: 0,
        closing: view.settlement?.narrative ?? '',
        contract: view.settlement?.contract_clause ?? '',
      },
    },
    questions: view.questions.map((question) => ({
      id: question.id,
      text: question.text,
      answer: '',
    })),
  };
}

export interface BorrowerEpisodeScreenProps {
  slug: string;
  navigate: (to: string) => void;
  borrowers?: import('../constants').BorrowerRecord[];
  contract?: import('../round2-bridge').BorrowerContract | null;
}

interface DialogueHistoryItem {
  id: string;
  speaker: string;
  text: string;
  kind: 'borrower' | 'envoy' | 'question';
}

interface PersistedEpisodeState {
  stage: 'letter' | 'dialogue' | 'ending';
  currentBeatId: string;
  mood: Mood;
  questionsUsedIds: string[];
  history: DialogueHistoryItem[];
  endingId: string | null;
}

type DialogueSubMode =
  | { kind: 'beat' }
  | { kind: 'envoy_quote'; quotedText: string; nextBeatId: string }
  | { kind: 'question_answer'; questionText: string; answerText: string };

/**
 * Polished fallback portrait: dark hooded silhouette with borrower's gold monogram
 * inside a circular 1px gold hairline, expressing neutral, pleased, or tense mood.
 */
function HoodedPortraitFallback({
  initials,
  mood,
}: {
  initials: string;
  mood: Mood;
}) {
  const haloOpacity = mood === 'pleased' ? 0.34 : mood === 'tense' ? 0.14 : 0.22;
  const ringStroke = mood === 'tense' ? 'rgba(201, 164, 92, 0.55)' : '#c9a45c';

  return (
    <svg
      viewBox="0 0 380 470"
      className="h-full w-auto max-h-[500px] select-none pointer-events-none"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`portraitHalo-${initials}`} cx="50%" cy="38%" r="48%">
          <stop offset="0%" stopColor="#c9a45c" stopOpacity={haloOpacity} />
          <stop offset="68%" stopColor="#0e0a08" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#0e0a08" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`cloakGrad-${initials}`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#1b130e" />
          <stop offset="55%" stopColor="#120d09" />
          <stop offset="100%" stopColor="#0e0a08" />
        </linearGradient>
      </defs>

      {/* Subtle warm radial aura behind figure */}
      <circle cx="190" cy="185" r="165" fill={`url(#portraitHalo-${initials})`} />

      {/* Outer circular 1px gold hairline medallion behind head & shoulders */}
      <circle
        cx="190"
        cy="176"
        r="122"
        stroke={ringStroke}
        strokeWidth="1"
        strokeOpacity={mood === 'pleased' ? '0.75' : '0.42'}
      />
      <circle
        cx="190"
        cy="176"
        r="112"
        stroke="#c9a45c"
        strokeWidth="0.75"
        strokeOpacity="0.24"
        strokeDasharray="4 4"
      />

      {/* Hooded Cloak & Shoulders Silhouette */}
      <path
        d="M 48 465 C 56 338 98 278 142 252 C 132 214 134 146 154 106 C 166 84 178 74 190 74 C 202 74 214 84 226 106 C 246 146 248 214 238 252 C 282 278 324 338 332 465 Z"
        fill={`url(#cloakGrad-${initials})`}
        stroke="#c9a45c"
        strokeWidth="1.1"
        strokeOpacity={mood === 'pleased' ? '0.85' : '0.55'}
      />

      {/* Inner Hood Shadow Cowl */}
      <path
        d="M 150 228 C 144 176 156 112 190 104 C 224 112 236 176 230 228 C 216 248 164 248 150 228 Z"
        fill="#090605"
        stroke="#c9a45c"
        strokeWidth="0.9"
        strokeOpacity="0.48"
      />

      {/* Subtle Expressive Brow / Visage Lines inside Cowl (Mood Cue) */}
      {mood === 'pleased' && (
        <g stroke="#c9a45c" strokeOpacity="0.65" strokeWidth="1.1">
          <path d="M 168 158 Q 176 153 183 157" />
          <path d="M 197 157 Q 204 153 212 158" />
          <path d="M 181 196 Q 190 202 199 196" strokeOpacity="0.55" />
        </g>
      )}
      {mood === 'neutral' && (
        <g stroke="#c9a45c" strokeOpacity="0.45" strokeWidth="1">
          <line x1="168" y1="158" x2="183" y2="158" />
          <line x1="197" y1="158" x2="212" y2="158" />
          <line x1="182" y1="197" x2="198" y2="197" strokeOpacity="0.35" />
        </g>
      )}
      {mood === 'tense' && (
        <g stroke="#c9a45c" strokeOpacity="0.7" strokeWidth="1.2">
          <line x1="167" y1="154" x2="184" y2="160" />
          <line x1="213" y1="154" x2="196" y2="160" />
          <path d="M 181 200 Q 190 195 199 200" strokeOpacity="0.5" />
        </g>
      )}

      {/* Draped Cloak Lapel Lines */}
      <path
        d="M 142 252 L 166 445 M 238 252 L 214 445"
        stroke="#c9a45c"
        strokeWidth="0.85"
        strokeOpacity="0.3"
      />

      {/* Circular Gold Hairline Monogram Medallion on Cloak Clasp */}
      <g transform="translate(190, 294)">
        <circle
          cx="0"
          cy="0"
          r="34"
          fill="#0e0a08"
          stroke="#c9a45c"
          strokeWidth="1.2"
        />
        <circle
          cx="0"
          cy="0"
          r="29"
          fill="none"
          stroke="#c9a45c"
          strokeOpacity="0.45"
          strokeWidth="0.8"
        />
        <text
          x="0"
          y="7"
          textAnchor="middle"
          fill="#c9a45c"
          fontSize="20"
          fontWeight="700"
          fontFamily="Cinzel, Georgia, serif"
          letterSpacing="0.08em"
        >
          {initials}
        </text>
      </g>
    </svg>
  );
}

export default function BorrowerEpisodeScreen({
  slug,
  navigate,
  borrowers: borrowersProp,
}: BorrowerEpisodeScreenProps) {
  const fitToViewport = useFitToViewport<HTMLDivElement>();
  // Deep links must not invent unlock from the full catalog.
  const borrowerList = borrowersProp ?? [];
  const borrower = borrowerList.find((b) => b.slug === slug) ?? null;
  const [serverView, setServerView] = useState<EpisodeView | null>(null);
  // A failed open() replaces the screen; a failed action never does.
  const [loadFailure, setLoadFailure] = useState<ReturnType<typeof describeLoadFailure> | null>(null);
  const [actionError, setActionError] = useState('');
  const [pending, setPending] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [serverReady, setServerReady] = useState(false);
  const episode = useMemo(
    () => (serverView ? viewToEpisode(serverView) : null),
    [serverView],
  );
  const questionLimit = serverView?.question_limit ?? 5;

  useEffect(() => {
    let cancelled = false;
    setServerReady(false);
    setLoadFailure(null);
    setActionError('');
    setServerView(null);
    episodeApi
      .open(slug)
      .then((view) => {
        if (!cancelled) setServerView(view);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setLoadFailure(describeLoadFailure(reason));
      })
      .finally(() => {
        if (!cancelled) setServerReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, loadAttempt]);

  /**
   * Run one server action. Only one runs at a time. On failure the conversation stays,
   * the message is shown, and the authoritative state is re-read (open() is idempotent),
   * so a timed-out settlement is never blindly sent a second time.
   */
  const runAction = (
    request: () => Promise<EpisodeView>,
    fallback: string,
    onSuccess?: (view: EpisodeView) => void,
  ) => {
    if (pending) return;
    setPending(true);
    setActionError('');
    request()
      .then((view) => {
        setServerView(view);
        onSuccess?.(view);
      })
      .catch((reason: unknown) => {
        setSubMode({ kind: 'beat' });
        setActionError(describeActionFailure(reason, fallback));
        return episodeApi
          .open(slug)
          .then(setServerView)
          .catch(() => undefined);
      })
      .finally(() => setPending(false));
  };

  // Shared timestamp-based countdown (same deadline constant & storage key as dashboard & desk)
  const [deadlineTimestamp] = useState<number>(() => {
    try {
      const saved = window.sessionStorage.getItem(DEADLINE_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (!Number.isNaN(parsed) && parsed > Date.now()) {
          return parsed;
        }
      }
      const initial = Date.now() + ROUND3_DEADLINE_DURATION_MS;
      window.sessionStorage.setItem(DEADLINE_STORAGE_KEY, String(initial));
      return initial;
    } catch {
      return ROUND3_DEADLINE_TIMESTAMP;
    }
  });

  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, deadlineTimestamp - Date.now())
  );

  useEffect(() => {
    const updateTimer = () => {
      setRemainingMs(Math.max(0, deadlineTimestamp - Date.now()));
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 250);
    const onVisibility = () => updateTimer();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [deadlineTimestamp]);

  const totalSecondsRemaining = Math.ceil(remainingMs / 1000);
  const countdownMinutes = Math.floor(totalSecondsRemaining / 60);
  const countdownSeconds = totalSecondsRemaining % 60;
  const formattedCountdown = `${String(countdownMinutes).padStart(2, '0')}:${String(
    countdownSeconds
  ).padStart(2, '0')}`;
  const isLastTwoMinutes = remainingMs <= 2 * 60 * 1000;

  // Cascading background preload: /images/round3/scenes/{slug}.webp -> /images/round3/borrowers.webp -> gradient fallback
  const [resolvedBgUrl, setResolvedBgUrl] = useState<string | null>(null);
  const [portraitUrl, setPortraitUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!borrower) return;
    let cancelled = false;

    const scenePath = `/images/round3/scenes/${borrower.slug}.webp`;
    const sceneImg = new Image();
    sceneImg.onload = () => {
      if (!cancelled) setResolvedBgUrl(scenePath);
    };
    sceneImg.onerror = () => {
      const fallbackImg = new Image();
      fallbackImg.onload = () => {
        if (!cancelled) setResolvedBgUrl(ROUND3_MENU_BACKGROUNDS.borrowers);
      };
      fallbackImg.onerror = () => {
        if (!cancelled) setResolvedBgUrl(null);
      };
      fallbackImg.src = ROUND3_MENU_BACKGROUNDS.borrowers;
    };
    sceneImg.src = scenePath;

    const portraitPath = `/images/round3/portraits/${borrower.slug}.webp`;
    const pImg = new Image();
    pImg.onload = () => {
      if (!cancelled) setPortraitUrl(portraitPath);
    };
    pImg.onerror = () => {
      if (!cancelled) setPortraitUrl(null);
    };
    pImg.src = portraitPath;

    return () => {
      cancelled = true;
    };
  }, [borrower]);

  // Persistent episode state (keyed by r3_episode_{slug})
  const [epState, setEpState] = useState<PersistedEpisodeState>({
    stage: 'letter',
    currentBeatId: 'live',
    mood: 'neutral',
    questionsUsedIds: [],
    history: [],
    endingId: null,
  });

  // Sub-mode inside dialogue stage (normal beat, brief player quote reaction, or question answer)
  const [subMode, setSubMode] = useState<DialogueSubMode>({ kind: 'beat' });
  const [questionDrawerOpen, setQuestionDrawerOpen] = useState<boolean>(false);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState<boolean>(false);

  useEffect(() => {
    setEpState({
      stage: 'letter',
      currentBeatId: 'live',
      mood: 'neutral',
      questionsUsedIds: [],
      history: [],
      endingId: null,
    });
    setSubMode({ kind: 'beat' });
    setQuestionDrawerOpen(false);
    setHistoryDrawerOpen(false);
  }, [slug]);

  useEffect(() => {
    if (!serverView) return;
    setEpState((prev) => ({
      ...prev,
      currentBeatId: 'live',
      mood: serverView.dialogue.mood,
      questionsUsedIds: serverView.questions.filter((question) => question.asked).map((question) => question.id),
      stage:
        serverView.current_state === 'SETTLED' && prev.stage === 'letter'
          ? 'ending'
          : serverView.current_state !== 'ACTIVE_QUESTIONING' &&
              serverView.current_state !== 'SETTLED' &&
              prev.stage === 'letter'
            ? 'dialogue'
            : prev.stage,
      endingId: serverView.current_state === 'SETTLED' ? 'settled' : prev.endingId,
    }));
    if (serverView.settlement && borrower) {
      writeBorrowerResult(borrower.slug, {
        status: 'finished',
        immediateCash: Number(serverView.settlement.recovered_amount),
        futureCommitted: 0,
      });
    } else if (borrower && serverView.current_state !== 'NOT_STARTED') {
      writeBorrowerResult(borrower.slug, { status: 'in_progress' });
    }
  }, [serverView, borrower]);

  const currentBeat =
    episode?.beats[epState.currentBeatId] ??
    (episode ? episode.beats[episode.startBeat] : null);

  // Active text for typewriter
  const fullTargetText =
    subMode.kind === 'envoy_quote'
      ? `“${subMode.quotedText}”`
      : subMode.kind === 'question_answer'
      ? subMode.answerText
      : currentBeat?.text ?? '';

  const [typedLength, setTypedLength] = useState<number>(0);
  const [skipQuestionsTyping, setSkipQuestionsTyping] = useState<boolean>(false);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (epState.stage !== 'dialogue') return;
    if (prefersReducedMotion || skipQuestionsTyping) {
      setTypedLength(fullTargetText.length);
      return;
    }

    setTypedLength(0);
    const intervalId = window.setInterval(() => {
      setTypedLength((prev) => {
        if (prev >= fullTargetText.length) {
          window.clearInterval(intervalId);
          return fullTargetText.length;
        }
        return prev + 2;
      });
    }, 18);

    return () => window.clearInterval(intervalId);
  }, [fullTargetText, epState.stage, prefersReducedMotion, skipQuestionsTyping]);

  const isTyping =
    epState.stage === 'dialogue' && typedLength < fullTargetText.length;
  const visibleDialogueText = fullTargetText.slice(0, typedLength);

  // Record initial beat in history once dialogue starts
  const handleStartDialogueFromLetter = () => {
    if (!serverView) return;
    setSkipQuestionsTyping(false);
    setSubMode({ kind: 'beat' });
    setEpState((prev) => ({
      ...prev,
      stage: 'dialogue',
      currentBeatId: 'live',
      mood: serverView.dialogue.mood,
    }));
    if (serverView.can_proceed) {
      runAction(() => episodeApi.proceed(slug), 'The interview could not continue.');
    }
  };

  const handleSelectChoice = (choice: Choice) => {
    if (!serverView || isTyping || pending) return;
    setSkipQuestionsTyping(false);
    setSubMode({
      kind: 'envoy_quote',
      quotedText: choice.text,
      nextBeatId: 'live',
    });
    runAction(() => episodeApi.choose(slug, choice.id), 'That response could not be recorded.');
  };

  const handleAdvanceDialogueBox = () => {
    if (!episode || !currentBeat) return;

    // 1. If currently typing, complete the text immediately
    if (isTyping) {
      setTypedLength(fullTargetText.length);
      return;
    }

    // 2. If showing the player's quoted choice line, advance to the borrower's reaction beat
    if (subMode.kind === 'envoy_quote') {
      const targetBeat = episode.beats[subMode.nextBeatId];
      setSkipQuestionsTyping(false);
      setSubMode({ kind: 'beat' });
      if (targetBeat) {
        setEpState((prev) => ({
          ...prev,
          currentBeatId: targetBeat.id,
          mood: targetBeat.mood,
        }));
      }
      return;
    }

    // 3. If showing a question's answer, return to the current beat with text already completed so choices show immediately
    if (subMode.kind === 'question_answer') {
      setSkipQuestionsTyping(true);
      setSubMode({ kind: 'beat' });
      return;
    }

    // 4. If on a beat that triggers an ending (no choices), advance to the ending contract scene
    if (currentBeat.ending) {
      const targetEndingId = currentBeat.ending;
      setEpState((prev) => ({
        ...prev,
        stage: 'ending',
        endingId: targetEndingId,
      }));
    }
  };

  const handleAskQuestion = (q: Question) => {
    if (!serverView || pending) return;
    if (serverView.questions.some((item) => item.id === q.id && item.asked)) return;
    if (serverView.questions_remaining <= 0) return;

    setQuestionDrawerOpen(false);
    setSkipQuestionsTyping(false);
    runAction(() => episodeApi.ask(slug, q.id), 'That question could not be asked.', (next) => {
      const answer = next.history.find((item) => item.id === `answer-${q.id}`);
      setSubMode({
        kind: 'question_answer',
        questionText: q.text,
        answerText: answer?.text ?? '',
      });
    });
  };

  // Keyboard shortcuts: Space/Enter for dialogue box or letter continue; 1-3 for choices; Escape for drawers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (questionDrawerOpen || historyDrawerOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setQuestionDrawerOpen(false);
          setHistoryDrawerOpen(false);
        }
        return;
      }

      if (epState.stage === 'letter') {
        if (e.key === 'Enter' || e.key === ' ') {
          const activeTag = document.activeElement?.tagName.toLowerCase();
          if (activeTag !== 'button') {
            e.preventDefault();
            handleStartDialogueFromLetter();
          }
        }
        return;
      }

      if (epState.stage === 'dialogue') {
        const showChoicesNow =
          !isTyping &&
          subMode.kind === 'beat' &&
          Boolean(currentBeat?.choices && currentBeat.choices.length > 0);

        if (showChoicesNow && currentBeat?.choices) {
          if (e.key === '1' && currentBeat.choices[0]) {
            e.preventDefault();
            handleSelectChoice(currentBeat.choices[0]);
            return;
          }
          if (e.key === '2' && currentBeat.choices[1]) {
            e.preventDefault();
            handleSelectChoice(currentBeat.choices[1]);
            return;
          }
          if (e.key === '3' && currentBeat.choices[2]) {
            e.preventDefault();
            handleSelectChoice(currentBeat.choices[2]);
            return;
          }
        }

        if (e.key === ' ' || e.key === 'Enter') {
          const activeTag = document.activeElement?.tagName.toLowerCase();
          if (activeTag === 'button') return;
          if (isTyping || subMode.kind !== 'beat' || Boolean(currentBeat?.ending)) {
            e.preventDefault();
            handleAdvanceDialogueBox();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Rule 6: If the slug is unknown, show a short message and a link back to the desk
  if (!serverReady) {
    return (
      <div ref={fitToViewport} className="r3-episode-scope w-full overflow-hidden flex items-center justify-center">
        <p className="r3-cinzel text-[18px] tracking-[0.12em] text-[#c9a45c] uppercase">
          Opening the interview…
        </p>
      </div>
    );
  }

  if (!borrower || loadFailure || !episode || !currentBeat) {
    return (
      <div ref={fitToViewport} className="r3-episode-scope w-full overflow-hidden flex flex-col items-center justify-center px-6 text-center gap-5">
        <p className="r3-cinzel text-[22px] tracking-[0.1em] text-[#f1e4c3] uppercase">
          {loadFailure?.title ?? 'Borrower Not Funded'}
        </p>
        <p className="r3-garamond text-[18px] text-[#f1e4c3]/80">
          {loadFailure?.message ??
            'This borrower is not unlocked for your team. Only positively funded Round 2 loans can be opened in Round 3.'}
        </p>
        {loadFailure?.retryable ? (
          <button
            type="button"
            onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            className="r3-cinzel text-[16px] font-semibold tracking-[0.14em] uppercase px-6 py-2.5 bg-[#c9a45c] text-[#0e0a08] hover:opacity-90 cursor-pointer"
          >
            Retry
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => navigate('/round-3/borrowers')}
          className="r3-cinzel text-[16px] font-semibold tracking-[0.14em] uppercase px-6 py-2.5 border border-[#c9a45c] text-[#c9a45c] hover:bg-[#c9a45c] hover:text-[#0e0a08] transition-colors cursor-pointer"
        >
          ← BACK TO BORROWERS
        </button>
      </div>
    );
  }

  const questionsRemaining = serverView?.questions_remaining ?? 0;

  const showChoicesArea =
    epState.stage === 'dialogue' &&
    !isTyping &&
    subMode.kind === 'beat' &&
    Boolean(currentBeat.choices && currentBeat.choices.length > 0);

  const resolvedEnding: Ending =
    (epState.endingId ? episode.endings[epState.endingId] : undefined) ??
    episode.endings.settled;

  const totalSettledGalleons = resolvedEnding.immediateCash;
  const remainingOutstanding = Number(serverView?.settlement?.remaining_outstanding ?? 0);

  const endingAccentHex = '#c9a45c';

  const activeNameplate =
    subMode.kind === 'envoy_quote'
      ? 'Treasury Envoy · Gringotts'
      : `${borrower.name} · ${borrower.company}`;

  return (
    <div ref={fitToViewport} className="r3-episode-scope relative w-full overflow-hidden select-none flex flex-col justify-between">
      {/* ====================================================================
          1. SCENE BACKGROUND (/images/round3/scenes/{slug}.webp -> borrowers.webp -> gradient)
          ==================================================================== */}
      <div
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden r3-episode-bg-fallback"
        aria-hidden="true"
      >
        {resolvedBgUrl && (
          <img
            src={resolvedBgUrl}
            alt=""
            className="h-full w-full object-cover object-center"
          />
        )}
        {/* Dark readability overlay */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(14, 10, 8, 0.92) 0%, rgba(14, 10, 8, 0.72) 48%, rgba(14, 10, 8, 0.55) 75%, rgba(14, 10, 8, 0.86) 100%), linear-gradient(180deg, rgba(14, 10, 8, 0.85) 0%, rgba(14, 10, 8, 0.25) 25%, rgba(14, 10, 8, 0.55) 68%, rgba(14, 10, 8, 0.96) 100%)',
          }}
        />
      </div>

      {/* ====================================================================
          2. THIN TOP BAR
          Left: "← BACK TO BORROWERS" + small link "Treasury Dashboard"
          Center: Borrower Name & Company
          Right: "OUTSTANDING {amount}" + Shared Timestamp Countdown
          ==================================================================== */}
      <header className="relative z-20 w-full border-b border-[#c9a45c]/30 bg-[#0e0a08]/80 px-8 py-3.5 flex items-center justify-between gap-6 shrink-0">
        {/* Left */}
        <div className="flex items-center gap-5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/round-3/borrowers')}
            className="r3-cinzel text-[16px] font-semibold tracking-[0.12em] text-[#c9a45c] hover:text-[#f1e4c3] transition-opacity cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#c9a45c] focus-visible:outline-offset-4"
          >
            ← BACK TO BORROWERS
          </button>

          <span className="h-4 w-px bg-[#c9a45c]/30 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={() => navigate('/round-3/dashboard')}
            className="r3-garamond text-[16px] text-[#f1e4c3]/75 hover:text-[#c9a45c] underline decoration-[#c9a45c]/40 underline-offset-4 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#c9a45c]"
          >
            Treasury Dashboard
          </button>
        </div>

        {/* Center: Borrower Name and Company */}
        <div className="flex items-baseline gap-3 min-w-0 truncate">
          <h1 className="r3-cinzel text-[18px] font-bold tracking-[0.12em] text-[#f1e4c3] uppercase truncate">
            {borrower.name}
          </h1>
          <span className="text-[#c9a45c]/50" aria-hidden="true">
            ·
          </span>
          <span className="r3-garamond text-[17px] text-[#c9a45c] truncate">
            {borrower.company}
          </span>
        </div>

        {/* Right: OUTSTANDING {amount} + Countdown */}
        <div className="flex items-center gap-6 shrink-0">
          <div className="r3-cinzel r3-tabular text-[16px] font-semibold tracking-[0.12em] text-[#c9a45c] uppercase whitespace-nowrap">
            DAY-15 BALANCE {serverView ? galleonsLabel(serverView.outstanding) : borrower.amount}
          </div>

          <span className="h-4 w-px bg-[#c9a45c]/30 shrink-0" aria-hidden="true" />

          <div
            className={`r3-garamond r3-tabular text-[18px] whitespace-nowrap ${
              isLastTwoMinutes ? 'r3-countdown-urgent font-semibold' : 'text-[#f1e4c3]'
            }`}
          >
            {formattedCountdown} until vault default
          </div>
        </div>
      </header>

      {/* ====================================================================
          3. STAGE CONTENT (Fits 1366x768 and 1920x1080 with zero page scroll)
          ==================================================================== */}
      <main className="relative z-10 flex-1 min-h-0 w-full flex flex-col justify-between overflow-hidden">
        {actionError ? (
          <div
            role="alert"
            className="absolute left-1/2 top-3 z-30 -translate-x-1/2 w-full max-w-[760px] border border-[#c9a45c] bg-[#140e0a]/95 px-5 py-3 flex items-start justify-between gap-4"
          >
            <p className="r3-garamond text-[17px] text-[#f1e4c3]">{actionError}</p>
            <button
              type="button"
              onClick={() => setActionError('')}
              className="r3-cinzel text-[14px] tracking-[0.12em] text-[#c9a45c] hover:text-[#f1e4c3] uppercase cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        ) : null}
        {/* ------------------------------------------------------------------
            STAGE A: OPENING PARCHMENT LETTER (Unchanged borrower.letter text)
            ------------------------------------------------------------------ */}
        {epState.stage === 'letter' && (
          <div className="flex-1 min-h-0 w-full flex items-center justify-center px-8 py-5">
            <div className="r3-parchment-fade w-full max-w-[880px] max-h-full border border-[#c9a45c]/65 bg-[#140e0a]/95 px-10 py-7 flex flex-col justify-between gap-4">
              <div className="border-b border-[#c9a45c]/30 pb-3 flex items-baseline justify-between gap-4 shrink-0">
                <span className="r3-cinzel text-[16px] tracking-[0.16em] text-[#c9a45c] uppercase">
                  SEALED DEBTOR CORRESPONDENCE · {borrower.company}
                </span>
                <span className="r3-garamond text-[16px] italic text-[#f1e4c3]/75">
                  Tone: {borrower.tone}
                </span>
              </div>

              {/* Borrower's existing letter paragraphs (unchanged) */}
              <div className="treasury-scroll overflow-y-auto pr-2 space-y-2.5">
                {(serverView?.opening_letter?.length ? serverView.opening_letter : borrower.letter).map((paragraph, idx) => (
                  <p
                    key={idx}
                    className={`r3-garamond text-[17px] leading-snug ${
                      idx === 0 || idx === (serverView?.opening_letter?.length ? serverView.opening_letter : borrower.letter).length - 1
                        ? 'font-semibold text-[#f1e4c3]'
                        : 'text-[#f1e4c3]/90'
                    }`}
                  >
                    {paragraph}
                  </p>
                ))}
              </div>

              <div className="border-t border-[#c9a45c]/30 pt-3.5 flex items-center justify-between gap-4 shrink-0">
                <span className="r3-garamond text-[16px] italic text-[#f1e4c3]/70">
                  Review the debtor’s correspondence before beginning the interview.
                </span>
                <button
                  type="button"
                  onClick={handleStartDialogueFromLetter}
                  className="r3-cinzel text-[16px] font-bold tracking-[0.16em] uppercase px-7 py-2.5 bg-[#c9a45c] text-[#0e0a08] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[#f1e4c3] focus-visible:outline-offset-4 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  Continue &gt;
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------
            STAGE B: VISUAL-NOVEL EPISODE DIALOGUE & CHOICES
            ------------------------------------------------------------------ */}
        {epState.stage === 'dialogue' && (
          <div className="relative flex-1 min-h-0 w-full flex flex-col justify-end px-10 pb-6 pt-4">
            {/* Large Borrower Portrait (Right / Center-Right) with 3 Moods */}
            <div
              data-mood={epState.mood}
              className="r3-portrait-stage pointer-events-none absolute right-[7%] bottom-[168px] top-3 flex items-end justify-center z-0"
            >
              {portraitUrl ? (
                <img
                  src={portraitUrl}
                  alt={borrower.name}
                  className="h-full w-auto max-h-[500px] object-contain"
                  style={{
                    filter:
                      epState.mood === 'pleased'
                        ? 'brightness(1.08) contrast(1.03)'
                        : epState.mood === 'tense'
                        ? 'brightness(0.84) contrast(1.12)'
                        : 'brightness(0.96)',
                  }}
                />
              ) : (
                <HoodedPortraitFallback
                  initials={borrower.initials}
                  mood={epState.mood}
                />
              )}
            </div>

            {/* Stack of Choices (Left, Above Dialogue Box) + "ASK A QUESTION (N left)" */}
            {showChoicesArea && currentBeat.choices && (
              <div className="relative z-10 w-full max-w-[780px] mb-4 flex flex-col items-start gap-2.5">
                <div className="w-full flex items-center justify-between gap-4 pb-1">
                  <span className="r3-cinzel text-[16px] tracking-[0.16em] text-[#c9a45c] uppercase">
                    CHOOSE YOUR RESPONSE
                  </span>

                  {/* ASK A QUESTION (N left) beside the choices; a defaulted borrower has no interview */}
                  {episode.questions.length > 0 ? (
                  <button
                    type="button"
                    disabled={questionsRemaining <= 0}
                    onClick={() => setQuestionDrawerOpen(true)}
                    className={`r3-cinzel text-[16px] font-semibold tracking-[0.12em] uppercase px-4 py-1.5 border transition-opacity whitespace-nowrap ${
                      questionsRemaining > 0
                        ? 'border-[#c9a45c] bg-[#0e0a08]/90 text-[#c9a45c] hover:text-[#f1e4c3] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#c9a45c]'
                        : 'border-[#c9a45c]/30 bg-[#0e0a08]/60 text-[#f1e4c3]/40 cursor-not-allowed'
                    }`}
                  >
                    ASK A QUESTION ({questionsRemaining} left)
                  </button>
                  ) : null}
                </div>

                {/* Numbered 1, 2, 3 Italic Small-Caps Choice Stack */}
                <div className="w-full flex flex-col divide-y divide-[#c9a45c]/25 border-y border-[#c9a45c]/35 bg-[#0e0a08]/88">
                  {currentBeat.choices.map((choice, idx) => (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() => handleSelectChoice(choice)}
                      className="r3-episode-choice group relative w-full text-left py-3 pl-5 pr-4 flex items-baseline gap-4 cursor-pointer"
                    >
                      {/* Gold left bar on hover/focus */}
                      <span
                        className="r3-episode-choice-bar absolute left-0 top-2 bottom-2 w-[3px] bg-[#c9a45c]"
                        aria-hidden="true"
                      />

                      <span className="r3-cinzel r3-tabular text-[17px] font-bold text-[#c9a45c] shrink-0">
                        {idx + 1}.
                      </span>

                      <span className="r3-choice-italic-caps text-[20px] leading-snug text-[#f1e4c3]/90 group-hover:text-[#f1e4c3]">
                        “{choice.text}”
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Bottom Dialogue Box (Dark Translucent, 1px Gold Hairline) */}
            <div className="relative z-10 w-full">
              {/* Nameplate Row Above Dialogue Box */}
              <div className="flex items-end justify-between gap-4">
                <div className="border-t border-x border-[#c9a45c]/60 bg-[#0e0a08]/95 px-5 py-1.5">
                  <span className="r3-cinzel text-[16px] font-semibold tracking-[0.12em] text-[#c9a45c] uppercase">
                    {activeNameplate}
                  </span>
                </div>

                <div className="flex items-center gap-4 pb-1.5">
                  <button
                    type="button"
                    onClick={() => setHistoryDrawerOpen(true)}
                    className="r3-garamond text-[16px] text-[#f1e4c3]/80 hover:text-[#c9a45c] underline decoration-[#c9a45c]/40 underline-offset-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#c9a45c]"
                  >
                    History ({serverView?.history.length ?? epState.history.length})
                  </button>
                </div>
              </div>

              {/* Clickable Dialogue Box */}
              <div
                role="button"
                tabIndex={0}
                onClick={handleAdvanceDialogueBox}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleAdvanceDialogueBox();
                  }
                }}
                aria-label="Dialogue panel. Press Enter or Space to complete or continue."
                className="w-full min-h-[138px] border border-[#c9a45c]/60 bg-[#0e0a08]/92 px-7 py-5 flex flex-col justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#c9a45c]"
              >
                <div className="space-y-1.5">
                  {subMode.kind === 'question_answer' && (
                    <div className="r3-garamond text-[16px] italic text-[#c9a45c]">
                      Inquiry: “{subMode.questionText}”
                    </div>
                  )}

                  <p
                    className={`r3-garamond text-[20px] leading-relaxed ${
                      subMode.kind === 'envoy_quote'
                        ? 'italic text-[#c9a45c]'
                        : 'text-[#f1e4c3]'
                    }`}
                  >
                    {visibleDialogueText}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="r3-garamond text-[16px] text-[#f1e4c3]/55">
                    {isTyping
                      ? 'Click or press Space to complete text…'
                      : subMode.kind === 'envoy_quote' ||
                        subMode.kind === 'question_answer'
                      ? 'Click or press Space to continue…'
                      : currentBeat.ending
                      ? 'Click or press Space to draw the settlement contract…'
                      : 'Select a response above (keys 1–3) or ask an optional question.'}
                  </span>

                  {(!showChoicesArea || isTyping) && (
                    <span className="r3-cinzel text-[16px] font-semibold tracking-[0.12em] text-[#c9a45c] uppercase">
                      {isTyping
                        ? 'SKIP »'
                        : currentBeat.ending
                        ? 'SEAL CONTRACT >'
                        : 'CONTINUE >'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------
            STAGE C: ENDING CONTRACT SCENE & STAMP (Also Read-Only Summary)
            ------------------------------------------------------------------ */}
        {epState.stage === 'ending' && (
          <div className="flex-1 min-h-0 w-full flex items-center justify-center px-8 py-5">
            <div className="r3-parchment-fade relative w-full max-w-[820px] border border-[#c9a45c] bg-[#140e0a]/95 px-10 py-8 flex flex-col justify-between gap-5">
              {/* Top Contract Header */}
              <div className="border-b border-[#c9a45c]/35 pb-3.5 flex items-baseline justify-between gap-4">
                <span className="r3-cinzel text-[16px] tracking-[0.18em] text-[#c9a45c] uppercase">
                  GRINGOTTS EMERGENCY TREASURY · COVENANT OF SETTLEMENT
                </span>
                <span className="r3-cinzel r3-tabular text-[16px] text-[#f1e4c3]/80">
                  DAY-15 BALANCE: {serverView ? galleonsLabel(serverView.outstanding) : borrower.amount}
                </span>
              </div>

              {/* Closing Narrative & Contract Text */}
              <div className="space-y-3">
                <p className="r3-garamond text-[18px] italic text-[#c9a45c]">
                  {resolvedEnding.closing}
                </p>
                <p className="r3-garamond text-[19px] leading-relaxed text-[#f1e4c3]">
                  {resolvedEnding.contract}
                </p>
              </div>

              {/* Contract Financial Terms */}
              <div className="border-y border-[#c9a45c]/35 py-4 flex items-center justify-between gap-6">
                <div className="space-y-1">
                  <div className="r3-cinzel text-[16px] tracking-[0.1em] text-[#f1e4c3]/75 uppercase">
                    IMMEDIATE PAYMENT
                  </div>
                  <div className="r3-cinzel r3-tabular text-[24px] font-bold text-[#f1e4c3]">
                    {resolvedEnding.immediateCash.toLocaleString()} G
                  </div>
                </div>

                <div className="h-10 w-px bg-[#c9a45c]/30" aria-hidden="true" />

                <div className="space-y-1">
                  <div className="r3-cinzel text-[16px] tracking-[0.1em] text-[#f1e4c3]/75 uppercase">
                    REMAINING OUTSTANDING
                  </div>
                  <div className="r3-cinzel r3-tabular text-[24px] font-bold text-[#f1e4c3]">
                    {remainingOutstanding.toLocaleString(undefined, { maximumFractionDigits: 4 })} G
                  </div>
                </div>

                <div className="h-10 w-px bg-[#c9a45c]/30" aria-hidden="true" />

                <div className="space-y-1 text-right">
                  <div className="r3-cinzel text-[16px] tracking-[0.1em] text-[#c9a45c] uppercase">
                    TOTAL RECOVERED
                  </div>
                  <div
                    className="r3-cinzel r3-tabular text-[24px] font-bold"
                    style={{ color: endingAccentHex }}
                  >
                    {totalSettledGalleons.toLocaleString()} G
                  </div>
                </div>
              </div>

              {/* Quill Signature + Slammed SETTLED Stamp */}
              <div className="relative py-2 flex items-center justify-between gap-6">
                <div className="space-y-1">
                  <span className="r3-garamond text-[16px] text-[#f1e4c3]/65 block">
                    Signed and witnessed in the Counting House:
                  </span>
                  <div className="r3-signature-reveal flex items-center gap-3 border-b border-[#c9a45c]/50 pb-1 pr-8">
                    <span className="r3-garamond italic text-[24px] text-[#c9a45c]">
                      {borrower.name}
                    </span>
                    {/* Small Quill Nib SVG */}
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                      className="text-[#c9a45c]"
                    >
                      <path
                        d="M20 4C14 4 9 8 6 14L3 21L10 18C16 15 20 10 20 4Z"
                        stroke="currentColor"
                        strokeWidth="1.4"
                      />
                    </svg>
                  </div>
                </div>

                {/* Official SETTLED Stamp */}
                <div
                  className="r3-stamp-slammed r3-cinzel r3-tabular px-4 py-2 text-[17px] font-bold tracking-[0.1em] uppercase"
                  style={{
                    color: endingAccentHex,
                    border: `2px solid ${endingAccentHex}`,
                    backgroundColor: 'rgba(14, 10, 8, 0.92)',
                  }}
                >
                  SETTLED · {totalSettledGalleons.toLocaleString()} G of {serverView ? galleonsLabel(serverView.outstanding) : borrower.amount}
                </div>
              </div>

              {/* Footer Action: RETURN TO THE DESK + History Link */}
              <div className="border-t border-[#c9a45c]/30 pt-4 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setHistoryDrawerOpen(true)}
                  className="r3-garamond text-[16px] text-[#f1e4c3]/80 hover:text-[#c9a45c] underline decoration-[#c9a45c]/40 underline-offset-4 cursor-pointer"
                >
                  View Episode Transcript ({serverView?.history.length ?? epState.history.length})
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/round-3/borrowers')}
                  className="r3-cinzel text-[16px] font-bold tracking-[0.16em] uppercase px-7 py-3 bg-[#c9a45c] text-[#0e0a08] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[#f1e4c3] focus-visible:outline-offset-4 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  RETURN TO THE DESK
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ====================================================================
          4. OPTIONAL QUESTIONS PANEL ("ASK A QUESTION")
          ==================================================================== */}
      {questionDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="r3-questions-modal-title"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e0a08]/88 px-6"
        >
          <div className="w-full max-w-[740px] border border-[#c9a45c] bg-[#0e0a08] p-7 flex flex-col gap-4">
            <div className="border-b border-[#c9a45c]/35 pb-3 flex items-baseline justify-between gap-4">
              <div>
                <h2
                  id="r3-questions-modal-title"
                  className="r3-cinzel text-[20px] font-bold tracking-[0.12em] text-[#f1e4c3] uppercase"
                >
                  Optional Investigation · {questionsRemaining} of {questionLimit} Left
                </h2>
                <p className="r3-garamond text-[16px] italic text-[#c9a45c] mt-0.5">
                  You can proceed without asking any.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setQuestionDrawerOpen(false)}
                className="r3-cinzel text-[16px] tracking-[0.12em] text-[#c9a45c] hover:text-[#f1e4c3] uppercase cursor-pointer"
              >
                Close ✕
              </button>
            </div>

            <div className="flex flex-col divide-y divide-[#c9a45c]/25">
              {episode.questions.map((q, idx) => {
                const isUsed = epState.questionsUsedIds.includes(q.id);
                const isDisabled = isUsed || questionsRemaining <= 0;

                return (
                  <button
                    key={q.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleAskQuestion(q)}
                    className={`w-full text-left py-3.5 px-3 flex items-baseline justify-between gap-4 transition-opacity ${
                      isDisabled
                        ? 'opacity-45 cursor-not-allowed'
                        : 'hover:bg-[#c9a45c]/10 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#c9a45c]'
                    }`}
                  >
                    <div className="flex items-baseline gap-3 min-w-0">
                      <span className="r3-cinzel r3-tabular text-[16px] font-semibold text-[#c9a45c] shrink-0">
                        0{idx + 1}.
                      </span>
                      <span className="r3-garamond text-[18px] text-[#f1e4c3]">
                        {q.text}
                      </span>
                    </div>

                    <span className="r3-cinzel text-[16px] tracking-[0.12em] text-[#c9a45c] uppercase shrink-0">
                      {isUsed ? 'ASKED' : 'ASK >'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          5. READ-ONLY DIALOGUE HISTORY PANEL ("History")
          ==================================================================== */}
      {historyDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="r3-history-modal-title"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#0e0a08]/88 px-6"
        >
          <div className="w-full max-w-[740px] max-h-[80vh] border border-[#c9a45c] bg-[#0e0a08] p-7 flex flex-col justify-between gap-4">
            <div className="border-b border-[#c9a45c]/35 pb-3 flex items-baseline justify-between gap-4 shrink-0">
              <h2
                id="r3-history-modal-title"
                className="r3-cinzel text-[20px] font-bold tracking-[0.12em] text-[#f1e4c3] uppercase"
              >
                Correspondence &amp; Interview Transcript
              </h2>

              <button
                type="button"
                onClick={() => setHistoryDrawerOpen(false)}
                className="r3-cinzel text-[16px] tracking-[0.12em] text-[#c9a45c] hover:text-[#f1e4c3] uppercase cursor-pointer"
              >
                Close ✕
              </button>
            </div>

            <div className="treasury-scroll overflow-y-auto pr-2 space-y-4 flex-1">
              {(serverView?.history.length ?? 0) === 0 ? (
                <p className="r3-garamond text-[17px] italic text-[#f1e4c3]/70">
                  No dialogue recorded yet.
                </p>
              ) : (
                serverView!.history.map((item) => (
                  <div
                    key={item.id}
                    className="border-b border-[#c9a45c]/20 pb-3 space-y-1"
                  >
                    <div className="r3-cinzel text-[16px] tracking-[0.1em] text-[#c9a45c] uppercase">
                      {item.speaker}
                    </div>
                    <p
                      className={`r3-garamond text-[18px] leading-relaxed ${
                        item.kind === 'envoy' || item.kind === 'question'
                          ? 'italic text-[#f1e4c3]/85'
                          : 'text-[#f1e4c3]'
                      }`}
                    >
                      {item.text}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

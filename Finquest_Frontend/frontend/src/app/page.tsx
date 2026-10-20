'use client';

/**
 * Main application page — orchestrates the complete Round 1 player journey.
 *
 * Journey: Join → Opening Video → Gringotts Arrival → Dashboard → Complaints
 *          → Dataset Archives → Investigation Workspace → Round 1 Results
 *
 * State is persisted in localStorage so a browser refresh restores the current
 * step (prototype-only; the real game restores state from the backend).
 */

import React, { useState, useEffect, useCallback } from 'react';

// Shell
import { TopBar } from '@/components/shell/TopBar';
import { JourneyStepper } from '@/components/shell/JourneyStepper';
import { LaptopNotice } from '@/components/shell/LaptopNotice';

// Story / Onboarding
import { JoinScreen } from '@/components/story/JoinScreen';
import { OpeningVideoScene } from '@/components/story/OpeningVideoScene';
import { ArrivalScene } from '@/components/story/ArrivalScene';

// Dashboard & Complaints
import { DashboardView } from '@/components/dashboard/DashboardView';
import { DashboardTour } from '@/components/dashboard/DashboardTour';
import { CustomerComplaintsView } from '@/components/dashboard/CustomerComplaintsView';

// Dataset Explorer
import { DatasetExplorer } from '@/components/data/DatasetExplorer';

// Workspace
import { InvestigationWorkspace } from '@/components/workspace/InvestigationWorkspace';

// Results
import { RoundResultsView } from '@/components/result/RoundResultsView';

// Game State
import {
  PrototypeState,
  GameJourneyStep,
  FindingSubmission,
  loadSavedState,
  saveState,
  resetPrototypeState,
  evaluateMockSubmission
} from '@/lib/mock/gameState';

export default function HollowLedgerApp() {
  // ── State ──────────────────────────────────────────────────────────────────
  const [state, setState] = useState<PrototypeState | null>(null);

  // Load from localStorage on mount (client-only)
  useEffect(() => {
    setState(loadSavedState());
  }, []);

  // Persist every state change
  const updateState = useCallback((patch: Partial<PrototypeState>) => {
    setState(prev => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      saveState(next);
      return next;
    });
  }, []);

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleJoinSuccess = (teamCode: string, teamName: string) => {
    updateState({ teamCode, teamName, currentStep: 'opening' });
  };

  const handleOpeningComplete = () => {
    updateState({ currentStep: 'arrival', hasSeenOpening: true });
  };

  const handleArrivalContinue = () => {
    updateState({
      currentStep: 'dashboard',
      hasSeenArrival: true,
      isTourActive: true,
      currentTourIndex: 0
    });
  };

  const handleStartTour = () => {
    updateState({ isTourActive: true, currentTourIndex: 0 });
  };

  const handleTourNext = () => {
    updateState(state
      ? { currentTourIndex: Math.min(state.currentTourIndex + 1, 5) }
      : {}
    );
  };

  const handleTourPrev = () => {
    updateState(state
      ? { currentTourIndex: Math.max(state.currentTourIndex - 1, 0) }
      : {}
    );
  };

  const handleTourClose = () => {
    updateState({ isTourActive: false, hasCompletedTour: true });
  };

  const handleNavigateTo = (step: GameJourneyStep) => {
    updateState({ currentStep: step });
  };

  const handleSubmitFindings = (submission: FindingSubmission) => {
    const simulationResult = evaluateMockSubmission(submission);
    updateState({
      submission,
      isSubmitted: true,
      simulationResult,
      currentStep: 'results'
    });
  };

  const handleResetDemo = () => {
    setState(resetPrototypeState());
  };

  // ── Guard: wait for client hydration ──────────────────────────────────────
  if (!state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--hl-bg)]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[var(--hl-gold)] border-t-transparent rounded-full animate-spin" />
          <span className="font-mono text-xs text-[var(--hl-text-muted)]">
            Connecting to Gringotts Sub-Level 7…
          </span>
        </div>
      </div>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  const showShell = state.currentStep !== 'join' &&
    state.currentStep !== 'opening' &&
    state.currentStep !== 'arrival';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--hl-bg)] text-[var(--hl-text-primary)]">
      {/* Small-viewport notice (< 768px) */}
      <LaptopNotice />

      {/* Top Application Bar — hidden on raw story screens */}
      {showShell && (
        <TopBar
          teamCode={state.teamCode}
          teamName={state.teamName}
          onResetDemo={handleResetDemo}
          onStartTour={handleStartTour}
          isTourActive={state.isTourActive}
        />
      )}

      {/* Journey Progress Stepper */}
      {showShell && (
        <JourneyStepper
          currentStep={state.currentStep}
          onSelectStep={handleNavigateTo}
        />
      )}

      {/* Main Content */}
      <main className="flex-1 py-6">
        {/* ── JOIN ────────────────────────────────────────────────────────── */}
        {state.currentStep === 'join' && (
          <JoinScreen
            initialCode={state.teamCode || 'AUROR-709'}
            onJoinSuccess={handleJoinSuccess}
          />
        )}

        {/* ── OPENING VIDEO ────────────────────────────────────────────────── */}
        {state.currentStep === 'opening' && (
          <OpeningVideoScene onComplete={handleOpeningComplete} />
        )}

        {/* ── GRINGOTTS ARRIVAL ────────────────────────────────────────────── */}
        {state.currentStep === 'arrival' && (
          <ArrivalScene onContinue={handleArrivalContinue} />
        )}

        {/* ── DASHBOARD ─────────────────────────────────────────────────────  */}
        {state.currentStep === 'dashboard' && (
          <>
            <DashboardView
              onNavigateToComplaints={() => handleNavigateTo('complaints')}
              onNavigateToArchives={() => handleNavigateTo('archives')}
              onNavigateToWorkspace={() => handleNavigateTo('workspace')}
              onTriggerTour={handleStartTour}
            />
            {state.isTourActive && (
              <DashboardTour
                currentStepIndex={state.currentTourIndex}
                onNext={handleTourNext}
                onPrev={handleTourPrev}
                onClose={handleTourClose}
              />
            )}
          </>
        )}

        {/* ── CUSTOMER COMPLAINTS ───────────────────────────────────────────  */}
        {state.currentStep === 'complaints' && (
          <CustomerComplaintsView
            onContinueToArchives={() => handleNavigateTo('archives')}
          />
        )}

        {/* ── DATASET ARCHIVES ──────────────────────────────────────────────  */}
        {state.currentStep === 'archives' && (
          <DatasetExplorer
            onNavigateToWorkspace={() => handleNavigateTo('workspace')}
          />
        )}

        {/* ── INVESTIGATION WORKSPACE ───────────────────────────────────────  */}
        {state.currentStep === 'workspace' && (
          <InvestigationWorkspace
            onSubmitFindings={handleSubmitFindings}
            onNavigateToArchives={() => handleNavigateTo('archives')}
          />
        )}

        {/* ── ROUND 1 RESULTS ───────────────────────────────────────────────  */}
        {state.currentStep === 'results' && state.simulationResult && (
          <RoundResultsView
            result={state.simulationResult}
            onBackToDashboard={() => handleNavigateTo('dashboard')}
            onResetDemo={handleResetDemo}
          />
        )}

        {/* Fallback if results requested but no simulation run yet */}
        {state.currentStep === 'results' && !state.simulationResult && (
          <div className="max-w-xl mx-auto p-8 text-center space-y-4">
            <p className="text-[var(--hl-text-secondary)] text-sm">
              No submission found. Complete the Investigation Workspace first.
            </p>
            <button
              onClick={() => handleNavigateTo('workspace')}
              className="font-mono text-xs text-[var(--hl-gold)] underline"
            >
              Go to Workspace
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

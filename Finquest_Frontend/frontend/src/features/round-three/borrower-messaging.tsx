"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, CheckCircle2, ChevronRight, Clock3,
  Coins, Feather, FileCheck2, FileX2, Lock, MessageSquare,
  Percent, RotateCcw, Scale, Send, ShieldAlert, Sparkles, X,
} from "lucide-react";
import type { CrisisAction } from "@/types/api";
import { SIX_BORROWERS, type BorrowerProfile } from "./borrower-data";

export interface ChatMessage {
  id: string;
  sender: "bank" | "borrower";
  senderName: string;
  signature?: string;
  text: string;
  timestamp: string;
  isOfferProposal?: boolean;
  offerDetails?: {
    upfront: number;
    rate: number;
    months: number;
  };
}

export interface BorrowerNegotiationState {
  unread: boolean;
  stage: "awaiting_dialogue" | "in_dialogue" | "offer_ready" | "offer_sent" | "agreement_sealed";
  messages: ChatMessage[];
  selectedPreset: "A" | "B" | "C";
  immediatePayment: number;
  interestRate: number;
  repaymentPeriod: number;
  negotiationOutcome?: "accepted" | "rejected" | "counter";
  stagedAmount?: number;
}

export function BorrowerMessagingApp({
  onReturnToDashboard,
  onActionStaged,
  stagedBorrowerIds,
  isLocked = false,
}: {
  onReturnToDashboard: () => void;
  onActionStaged: (action: CrisisAction) => void;
  stagedBorrowerIds: string[];
  isLocked?: boolean;
}) {
  const [selectedBorrowerId, setSelectedBorrowerId] = useState<string | null>(null);

  // Per-borrower negotiation state persistence
  const [borrowerStates, setBorrowerStates] = useState<Record<string, BorrowerNegotiationState>>(() => {
    const initial: Record<string, BorrowerNegotiationState> = {};
    for (const b of SIX_BORROWERS) {
      initial[b.id] = {
        unread: true,
        stage: "awaiting_dialogue",
        messages: [
          {
            id: `init-bank-${b.id}`,
            sender: "bank",
            senderName: "Gringotts Treasury Council",
            text: `Greetings, ${b.name.split(" ")[0]}. We wish to negotiate an early debt settlement today under Gringotts Emergency Powers.`,
            timestamp: "09:02 AM",
          },
          {
            id: `init-borrower-${b.id}`,
            sender: "borrower",
            senderName: b.name,
            signature: b.signature,
            text: b.initialDialogue,
            timestamp: "09:03 AM",
          },
        ],
        selectedPreset: "B",
        immediatePayment: Math.round(b.principal * 0.55),
        interestRate: 7.5,
        repaymentPeriod: 12,
      };
    }
    return initial;
  });

  const [typingBorrowerId, setTypingBorrowerId] = useState<string | null>(null);
  const isQuillWriting = selectedBorrowerId === typingBorrowerId;
  const replyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const activeBorrower = SIX_BORROWERS.find((b) => b.id === selectedBorrowerId);
  const activeState = selectedBorrowerId ? borrowerStates[selectedBorrowerId] : null;

  // Auto-scroll within the conversation
  useEffect(() => {
    if (selectedBorrowerId) {
      const thread = messagesEndRef.current?.parentElement;
      thread?.scrollTo({ top: thread.scrollHeight, behavior: "smooth" });
    }
  }, [selectedBorrowerId, activeState?.messages.length, isQuillWriting]);

  useEffect(() => () => {
    if (replyTimerRef.current) clearTimeout(replyTimerRef.current);
  }, []);

  // Open individual chat (clears unread marker)
  const handleOpenBorrower = (id: string) => {
    setSelectedBorrowerId(id);
    setBorrowerStates((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        unread: false,
      },
    }));
  };

  // Back button to return to the 6-borrower inbox
  const handleBackToInbox = () => {
    setSelectedBorrowerId(null);
  };

  // Participant chooses one of the dialogue options
  const handleSelectDialogue = (optionKey: "A" | "B" | "C") => {
    if (!activeBorrower || !selectedBorrowerId || !activeState) return;
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    let bankText = "";
    let borrowerText = "";
    if (optionKey === "A") {
      bankText = "What immediate upfront bullion can your estate disburse to the vaults today?";
      borrowerText = activeBorrower.step3DialogueA;
    } else if (optionKey === "B") {
      bankText = "We are prepared to concede revised interest rates in exchange for prompt settlement.";
      borrowerText = activeBorrower.step3DialogueB;
    } else {
      bankText = "We must settle this account now. We are structuring a formal settlement covenant.";
      borrowerText = activeBorrower.step3DialogueC;
    }

    const newBankMsg: ChatMessage = {
      id: `bank-${Date.now()}`,
      sender: "bank",
      senderName: "Gringotts Treasury Officer",
      text: bankText,
      timestamp: now,
    };

    setTypingBorrowerId(selectedBorrowerId);

    setBorrowerStates((prev) => ({
      ...prev,
      [selectedBorrowerId]: {
        ...prev[selectedBorrowerId],
        stage: "in_dialogue",
        messages: [...prev[selectedBorrowerId].messages, newBankMsg],
      },
    }));

    replyTimerRef.current = setTimeout(() => {
      const newBorrowerMsg: ChatMessage = {
        id: `borrower-${Date.now()}`,
        sender: "borrower",
        senderName: activeBorrower.name,
        signature: activeBorrower.signature,
        text: borrowerText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setBorrowerStates((prev) => ({
        ...prev,
        [selectedBorrowerId]: {
          ...prev[selectedBorrowerId],
          stage: "offer_ready",
          messages: [...prev[selectedBorrowerId].messages, newBorrowerMsg],
        },
      }));
      setTypingBorrowerId(null);
    }, 1100);
  };

  // Change preset terms
  const handleSelectPreset = (preset: "A" | "B" | "C") => {
    if (!activeBorrower || !selectedBorrowerId) return;

    let upfrontPct = 0.55;
    let rate = 7.5;
    let months = 12;

    if (preset === "A") {
      upfrontPct = 0.35;
      rate = 5.0;
      months = 18;
    } else if (preset === "C") {
      upfrontPct = 0.8;
      rate = 11.0;
      months = 6;
    }

    setBorrowerStates((prev) => ({
      ...prev,
      [selectedBorrowerId]: {
        ...prev[selectedBorrowerId],
        selectedPreset: preset,
        immediatePayment: Math.round(activeBorrower.principal * upfrontPct),
        interestRate: rate,
        repaymentPeriod: months,
      },
    }));
  };

  // Numerical and slider synchronization
  const handlePaymentChange = (val: number) => {
    if (!selectedBorrowerId || !activeBorrower) return;
    const clamped = Math.max(Math.round(activeBorrower.principal * 0.15), Math.min(activeBorrower.principal, val));
    setBorrowerStates((prev) => ({
      ...prev,
      [selectedBorrowerId]: { ...prev[selectedBorrowerId], immediatePayment: clamped },
    }));
  };

  const handleRateChange = (val: number) => {
    if (!selectedBorrowerId) return;
    const clamped = Math.max(2.0, Math.min(16.0, val));
    setBorrowerStates((prev) => ({
      ...prev,
      [selectedBorrowerId]: { ...prev[selectedBorrowerId], interestRate: clamped },
    }));
  };

  const handlePeriodChange = (val: number) => {
    if (!selectedBorrowerId) return;
    const clamped = Math.max(3, Math.min(36, val));
    setBorrowerStates((prev) => ({
      ...prev,
      [selectedBorrowerId]: { ...prev[selectedBorrowerId], repaymentPeriod: clamped },
    }));
  };

  // Accept counteroffer directly
  const handleAcceptCounteroffer = () => {
    if (!activeBorrower || !selectedBorrowerId || !activeState || isLocked) return;
    if (stagedBorrowerIds.length >= 3 && !stagedBorrowerIds.includes(activeBorrower.id)) return;
    const terms = activeBorrower.counterTerms;

    onActionStaged({
      kind: "recover_debt",
      borrower_id: activeBorrower.id,
      amount: String(terms.upfront),
    });

    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const acceptMsg: ChatMessage = {
      id: `counter-acc-${Date.now()}`,
      sender: "bank",
      senderName: "Gringotts Treasury",
      text: `Counteroffer accepted. Covenant terms locked: ${terms.upfront} G upfront at ${terms.rate.toFixed(1)}% over ${terms.months} months.`,
      timestamp: now,
    };

    setBorrowerStates((prev) => ({
      ...prev,
      [selectedBorrowerId]: {
        ...prev[selectedBorrowerId],
        stage: "agreement_sealed",
        negotiationOutcome: "accepted",
        immediatePayment: terms.upfront,
        interestRate: terms.rate,
        repaymentPeriod: terms.months,
        stagedAmount: terms.upfront,
        messages: [...prev[selectedBorrowerId].messages, acceptMsg],
      },
    }));
  };

  // Dispatch covenant offer
  const handleSendOffer = () => {
    if (!activeBorrower || !selectedBorrowerId || !activeState || isLocked) return;
    if (stagedBorrowerIds.length >= 3 && !stagedBorrowerIds.includes(activeBorrower.id)) return;
    setTypingBorrowerId(selectedBorrowerId);

    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const offerMsg: ChatMessage = {
      id: `offer-${Date.now()}`,
      sender: "bank",
      senderName: "Gringotts Treasury Officer",
      text: `OFFICIAL COVENANT PROPOSAL: ${activeState.immediatePayment} G immediate cash transfer · ${activeState.interestRate.toFixed(1)}% interest · ${activeState.repaymentPeriod} months amortization.`,
      timestamp: now,
      isOfferProposal: true,
      offerDetails: {
        upfront: activeState.immediatePayment,
        rate: activeState.interestRate,
        months: activeState.repaymentPeriod,
      },
    };

    setBorrowerStates((prev) => ({
      ...prev,
      [selectedBorrowerId]: {
        ...prev[selectedBorrowerId],
        stage: "offer_sent",
        messages: [...prev[selectedBorrowerId].messages, offerMsg],
      },
    }));

    // Personality & deterministic evaluation logic
    replyTimerRef.current = setTimeout(() => {
      const upfrontRatio = activeState.immediatePayment / activeBorrower.principal;
      const rate = activeState.interestRate;

      let outcome: "accepted" | "rejected" | "counter" = "counter";
      let replyText = "";

      if (upfrontRatio <= 0.75 && rate <= activeBorrower.maxAcceptableRate) {
        outcome = "accepted";
        replyText = activeBorrower.acceptedDialogue;
      } else if (upfrontRatio > 0.85 || rate > 13.0) {
        outcome = "rejected";
        replyText = activeBorrower.rejectedDialogue;
      } else {
        outcome = "counter";
        replyText = activeBorrower.counterDialogue;
      }

      const replyMsg: ChatMessage = {
        id: `reply-${Date.now()}`,
        sender: "borrower",
        senderName: activeBorrower.name,
        signature: activeBorrower.signature,
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      if (outcome === "accepted") {
        onActionStaged({
          kind: "recover_debt",
          borrower_id: activeBorrower.id,
          amount: String(activeState.immediatePayment),
        });
      }

      setBorrowerStates((prev) => ({
        ...prev,
        [selectedBorrowerId]: {
          ...prev[selectedBorrowerId],
          stage: outcome === "accepted" ? "agreement_sealed" : "offer_ready",
          negotiationOutcome: outcome,
          stagedAmount: outcome === "accepted" ? activeState.immediatePayment : undefined,
          messages: [...prev[selectedBorrowerId].messages, replyMsg],
        },
      }));
      setTypingBorrowerId(null);
    }, 1200);
  };

  // ══════════════════════════════════════════════════════════════════════════════
  // VIEW 1: INBOX VIEW (EXACTLY 6 BORROWERS IN A SOPHISTICATED GRID)
  // ══════════════════════════════════════════════════════════════════════════════
  if (!selectedBorrowerId || !activeBorrower || !activeState) {
    return (
      <section className="r3-borrower-inbox-screen" aria-label="Borrower Communication Inbox">
        {/* Inbox Sub-header */}
        <header className="r3-inbox-header">
          <div className="r3-inbox-header-titles">
            <button className="r3-return-dash-btn" onClick={onReturnToDashboard}>
              <ArrowLeft /> RETURN TO TREASURY DASHBOARD
            </button>
            <div className="r3-inbox-title-group">
              <span className="eyebrow">Gringotts Credit Recovery Division · Station 01</span>
              <h2>DEBTOR CORRESPONDENCE TERMINAL</h2>
            </div>
          </div>
          <div className="r3-inbox-legend">
            <span>Portfolio: <strong>6 Borrowers</strong></span>
            <span className="r3-inbox-legend-sep">|</span>
            <span>Agreements: <strong>{stagedBorrowerIds.length}/3 Completed</strong></span>
            <span className="r3-inbox-legend-sep">|</span>
            <span>Outstanding Bullion: <strong>1,570 G</strong></span>
          </div>
        </header>

        {isLocked && (
          <div className="r3-track-locked-banner" style={{ margin: "0 0 16px" }}>
            <CheckCircle2 />
            <span>Borrower Recovery decisions are locked in. Viewing canonical agreements in read-only audit mode.</span>
          </div>
        )}

        {/* 6-Borrower Responsive Grid */}
        <div className="r3-inbox-grid">
          {SIX_BORROWERS.map((b) => {
            const st = borrowerStates[b.id];
            const isStaged = stagedBorrowerIds.includes(b.id) || st?.stage === "agreement_sealed";
            const lastMsg = st?.messages[st.messages.length - 1];

            return (
              <div
                key={b.id}
                className={`r3-inbox-card ${isStaged ? "is-sealed" : ""}`}
                onClick={() => handleOpenBorrower(b.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && handleOpenBorrower(b.id)}
              >
                {/* 1. Portrait / Monogram */}
                <div
                  className="r3-borrower-avatar"
                  style={{ background: b.avatarBg, borderColor: b.avatarBorder }}
                >
                  <span>{b.avatarInitials}</span>
                </div>

                <div className="r3-inbox-card-content">
                  <div className="r3-inbox-card-top-line">
                    <div>
                      <h4>{b.name}</h4>
                      <small className="r3-inbox-personality">{b.personality}</small>
                    </div>
                    <strong className="r3-inbox-principal">{b.principal} G</strong>
                  </div>

                  {/* 1-Line Last-Message Snippet */}
                  <p className="r3-inbox-preview-text">
                    {lastMsg ? lastMsg.text : "Pending communication..."}
                  </p>

                  {/* Status Indicator */}
                  <div className="r3-inbox-bottom-line">
                    {isStaged ? (
                      <span className="r3-sealed-badge"><CheckCircle2 /> Covenant Sealed</span>
                    ) : st?.stage === "in_dialogue" || st?.stage === "offer_ready" ? (
                      <span className="r3-active-badge">Active Negotiation</span>
                    ) : (
                      <span className="r3-pending-badge">Pending Review</span>
                    )}

                    <span className="r3-open-link">
                      Open Correspondence <ChevronRight />
                    </span>
                  </div>
                </div>

                {st?.unread && <span className="r3-unread-dot" title="Unread owl dispatch" />}
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // VIEW 2: INDIVIDUAL FULL-SCREEN CHAT (NO SIDEBAR, COMPLETE WORKSPACE)
  // ══════════════════════════════════════════════════════════════════════════════
  const isCovenantSealed = activeState.stage === "agreement_sealed" || stagedBorrowerIds.includes(activeBorrower.id);

  return (
    <section className="r3-borrower-chat-screen" aria-label="Magical Correspondence Channel">
      {/* 1. Dedicated Header with Explicit 'BACK TO BORROWERS' button */}
      <header className="r3-chat-header">
        <div className="r3-chat-header-left">
          <button className="r3-back-inbox-btn" onClick={handleBackToInbox}>
            <ArrowLeft /> BACK TO BORROWERS
          </button>

          <div className="r3-chat-active-profile">
            <div
              className="r3-small-avatar"
              style={{ background: activeBorrower.avatarBg, borderColor: activeBorrower.avatarBorder }}
            >
              {activeBorrower.avatarInitials}
            </div>
            <div className="r3-profile-headings">
              <div className="r3-name-row">
                <h3>{activeBorrower.name}</h3>
                <span className="r3-debtor-id-pill">{activeBorrower.id}</span>
              </div>
              <div className="r3-chat-status-line">
                <span className="r3-pulse-dot" />
                <span>Owl Link Active · {activeBorrower.personality} · {activeBorrower.estate}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="r3-chat-header-right">
          <div className="r3-debt-indicator-box">
            <small>Total Debt Claim</small>
            <strong>{activeBorrower.principal} G</strong>
          </div>
          <button className="r3-return-dash-btn" onClick={onReturnToDashboard}>
            RETURN TO DASHBOARD
          </button>
        </div>
      </header>

      {/* 2. Full-Screen Magical Correspondence Workspace */}
      <div className="r3-single-conversation-workspace">
        <div className="r3-parchment-sheet-container">
          {/* Parchment Official Watermark Header */}
          <div className="r3-parchment-sheet-header">
            <div className="r3-sheet-crest-rule">
              <span className="r3-crest-line" />
              <div className="r3-crest-emblem">GRINGOTTS COVENANT TRANSMISSION</div>
              <span className="r3-crest-line" />
            </div>
            <div className="r3-sheet-meta-bar">
              <span>Account: <strong>{activeBorrower.name} ({activeBorrower.id})</strong></span>
              <span>Collateral: <strong>{activeBorrower.collateralDetails}</strong></span>
              <span>Standing: <strong>{activeBorrower.riskRating}</strong></span>
            </div>
          </div>

          {isLocked && (
            <div className="r3-chat-locked-notice">
              <CheckCircle2 />
              <span>Borrower Recovery decisions are locked in. Viewing canonical agreement in read-only audit mode.</span>
            </div>
          )}
          {!isLocked && stagedBorrowerIds.length >= 3 && !isCovenantSealed && (
            <div className="r3-chat-locked-notice">
              <Lock />
              <span>Maximum Agreement Quota Reached: 3 borrower covenants have already been completed (3/3). No additional covenants can be sealed.</span>
            </div>
          )}

          {/* Messages Thread (Magical Ink Correspondence) */}
          <div className="r3-correspondence-thread">
            {activeState.messages.map((msg, index) => {
              const isBank = msg.sender === "bank";
              const isNewest = index === activeState.messages.length - 1;

              return (
                <div
                  key={msg.id}
                  className={`r3-correspondence-entry ${isBank ? "is-bank-entry" : "is-borrower-entry"} ${isNewest ? "is-newest-ink" : ""}`}
                >
                  <div className="r3-entry-header">
                    <span className="r3-entry-author">{msg.senderName}</span>
                    <time className="r3-entry-time">{msg.timestamp}</time>
                  </div>

                  <div className="r3-entry-body">
                    <p>{msg.text}</p>
                  </div>

                  {/* Debtor Handwritten Signature */}
                  {msg.signature && !isBank && (
                    <div className="r3-entry-signature">
                      <span>~ {msg.signature}</span>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Enchanted Quill Writing Indicator */}
            {isQuillWriting && (
              <div className="r3-quill-indicator-row">
                <span className="r3-typing-dots" aria-hidden="true"><i /><i /><i /></span>
                <span className="r3-quill-text">{activeBorrower.name} is typing</span>
              </div>
            )}

            {/* Sealed Agreement Official Stamp */}
            {isCovenantSealed && (
              <div className="r3-covenant-wax-seal-card">
                <div className="r3-wax-seal-emblem">
                  <FileCheck2 />
                </div>
                <div className="r3-wax-seal-text">
                  <h4>OFFICIAL REPAYMENT COVENANT SEALED</h4>
                  <p>
                    {activeBorrower.name} has signed the early settlement agreement. Upfront bullion of <strong>+{activeState.immediatePayment} G</strong> has been secured into Gringotts Emergency Reserves.
                  </p>
                </div>
              </div>
            )}

            {/* Rejection Stamp */}
            {activeState.negotiationOutcome === "rejected" && !isCovenantSealed && (
              <div className="r3-rejection-seal-card">
                <div className="r3-rejection-emblem">
                  <FileX2 />
                </div>
                <div className="r3-rejection-text">
                  <h4>OFFER REJECTED BY BORROWER</h4>
                  <p>
                    {activeBorrower.name} refused the terms. Adjust the sliders below or select a balanced preset to resume negotiations.
                  </p>
                </div>
              </div>
            )}

            {/* Counteroffer Proposal Codicil */}
            {activeState.negotiationOutcome === "counter" && !isCovenantSealed && (
              <div className="r3-counteroffer-codicil-card">
                <div className="r3-counteroffer-head">
                  <span className="eyebrow">DEBTOR COUNTER-PROPOSAL</span>
                  <h4>{activeBorrower.name} has proposed alternative terms:</h4>
                </div>
                <div className="r3-counteroffer-terms-grid">
                  <div>
                    <small>Proposed Cash</small>
                    <strong>+{activeBorrower.counterTerms.upfront} G</strong>
                  </div>
                  <div>
                    <small>Interest Rate</small>
                    <strong>{activeBorrower.counterTerms.rate.toFixed(1)}%</strong>
                  </div>
                  <div>
                    <small>Amortization</small>
                    <strong>{activeBorrower.counterTerms.months} Months</strong>
                  </div>
                </div>
                <button
                  className="lv-primary r3-accept-counter-btn"
                  onClick={handleAcceptCounteroffer}
                  disabled={isQuillWriting || isLocked || (stagedBorrowerIds.length >= 3 && !isCovenantSealed)}
                >
                  <CheckCircle2 /> ACCEPT DEBTOR COUNTEROFFER (+{activeBorrower.counterTerms.upfront} G)
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* 3. Interactive Negotiation Instrument (Bottom Drawer) */}
          {!isCovenantSealed && (
            <div className="r3-negotiation-instrument-drawer">
              {/* STEP A: Predefined Dialogue Choices */}
              {(activeState.stage === "awaiting_dialogue" || activeState.stage === "in_dialogue") && (
                <div className="r3-dialogue-prompt-box">
                  <div className="r3-dialogue-prompt-title">
                    <MessageSquare />
                    <span>SELECT YOUR NEGOTIATION APPROACH:</span>
                  </div>
                  <div className="r3-dialogue-choices-row">
                    <button
                      className="r3-choice-card"
                      onClick={() => handleSelectDialogue("A")}
                      disabled={isQuillWriting}
                    >
                      <div className="r3-choice-num">1</div>
                      <div className="r3-choice-text">
                        <strong>INQUIRE LIQUIDITY</strong>
                        <p>"What immediate upfront bullion can your estate disburse to the vaults today?"</p>
                      </div>
                    </button>

                    <button
                      className="r3-choice-card"
                      onClick={() => handleSelectDialogue("B")}
                      disabled={isQuillWriting}
                    >
                      <div className="r3-choice-num">2</div>
                      <div className="r3-choice-text">
                        <strong>PROPOSE CONCESSIONS</strong>
                        <p>"We are prepared to concede revised interest rates in exchange for prompt settlement."</p>
                      </div>
                    </button>

                    <button
                      className="r3-choice-card"
                      onClick={() => handleSelectDialogue("C")}
                      disabled={isQuillWriting}
                    >
                      <div className="r3-choice-num">3</div>
                      <div className="r3-choice-text">
                        <strong>FORMAL SETTLEMENT</strong>
                        <p>"We must settle this account now. We are structuring a formal settlement covenant."</p>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* STEP B: Compact Banking Offer Instrument */}
              {(activeState.stage === "offer_ready" || activeState.stage === "offer_sent") && (
                <div className="r3-banking-instrument-panel">
                  {/* Preset Buttons */}
                  <div className="r3-instrument-presets-row">
                    <span className="r3-instrument-label">OFFER PROFILES:</span>
                    <button
                      className={`r3-preset-pill ${activeState.selectedPreset === "A" ? "is-selected" : ""}`}
                      onClick={() => handleSelectPreset("A")}
                      disabled={isQuillWriting}
                    >
                      <strong>CONSERVATIVE</strong>
                      <span>{Math.round(activeBorrower.principal * 0.35)} G · 5.0% · 18 Mo</span>
                    </button>

                    <button
                      className={`r3-preset-pill ${activeState.selectedPreset === "B" ? "is-selected" : ""}`}
                      onClick={() => handleSelectPreset("B")}
                      disabled={isQuillWriting}
                    >
                      <strong>BALANCED</strong>
                      <span>{Math.round(activeBorrower.principal * 0.55)} G · 7.5% · 12 Mo</span>
                    </button>

                    <button
                      className={`r3-preset-pill ${activeState.selectedPreset === "C" ? "is-selected" : ""}`}
                      onClick={() => handleSelectPreset("C")}
                      disabled={isQuillWriting}
                    >
                      <strong>AGGRESSIVE</strong>
                      <span>{Math.round(activeBorrower.principal * 0.8)} G · 11.0% · 6 Mo</span>
                    </button>
                  </div>

                  {/* 3 Functional Synchronized Brass Sliders */}
                  <div className="r3-instrument-sliders-grid">
                    {/* Slider 1: Immediate Payment */}
                    <div className="r3-knurled-slider-box">
                      <div className="r3-slider-top">
                        <label htmlFor="input-payment">UPFRONT CASH TO VAULT</label>
                        <div className="r3-numeric-badge">
                          <input
                            id="input-payment"
                            type="number"
                            min={Math.round(activeBorrower.principal * 0.15)}
                            max={activeBorrower.principal}
                            step={5}
                            value={activeState.immediatePayment}
                            onChange={(e) => handlePaymentChange(parseInt(e.target.value) || 0)}
                            className="r3-knurled-number-input"
                          />
                          <span>G</span>
                        </div>
                      </div>
                      <input
                        id="slider-payment"
                        type="range"
                        min={Math.round(activeBorrower.principal * 0.15)}
                        max={activeBorrower.principal}
                        step={5}
                        value={activeState.immediatePayment}
                        onChange={(e) => handlePaymentChange(parseInt(e.target.value))}
                        className="r3-brass-range"
                      />
                      <div className="r3-slider-ticks">
                        <span>Min: {Math.round(activeBorrower.principal * 0.15)} G</span>
                        <span>100%: {activeBorrower.principal} G</span>
                      </div>
                    </div>

                    {/* Slider 2: Interest Rate */}
                    <div className="r3-knurled-slider-box">
                      <div className="r3-slider-top">
                        <label htmlFor="input-rate">COVENANT INTEREST RATE</label>
                        <div className="r3-numeric-badge">
                          <input
                            id="input-rate"
                            type="number"
                            min={2.0}
                            max={16.0}
                            step={0.5}
                            value={activeState.interestRate}
                            onChange={(e) => handleRateChange(parseFloat(e.target.value) || 0)}
                            className="r3-knurled-number-input"
                          />
                          <span>%</span>
                        </div>
                      </div>
                      <input
                        id="slider-rate"
                        type="range"
                        min={2.0}
                        max={16.0}
                        step={0.5}
                        value={activeState.interestRate}
                        onChange={(e) => handleRateChange(parseFloat(e.target.value))}
                        className="r3-brass-range"
                      />
                      <div className="r3-slider-ticks">
                        <span>Min: 2.0%</span>
                        <span>Max: 16.0%</span>
                      </div>
                    </div>

                    {/* Slider 3: Repayment Period */}
                    <div className="r3-knurled-slider-box">
                      <div className="r3-slider-top">
                        <label htmlFor="input-period">AMORTIZATION PERIOD</label>
                        <div className="r3-numeric-badge">
                          <input
                            id="input-period"
                            type="number"
                            min={3}
                            max={36}
                            step={1}
                            value={activeState.repaymentPeriod}
                            onChange={(e) => handlePeriodChange(parseInt(e.target.value) || 0)}
                            className="r3-knurled-number-input"
                          />
                          <span>Mo</span>
                        </div>
                      </div>
                      <input
                        id="slider-period"
                        type="range"
                        min={3}
                        max={36}
                        step={1}
                        value={activeState.repaymentPeriod}
                        onChange={(e) => handlePeriodChange(parseInt(e.target.value))}
                        className="r3-brass-range"
                      />
                      <div className="r3-slider-ticks">
                        <span>Min: 3 Mo</span>
                        <span>Max: 36 Mo</span>
                      </div>
                    </div>
                  </div>

                  {/* Summary & Dispatch Button */}
                  <div className="r3-instrument-summary-strip">
                    <div className="r3-strip-metrics">
                      <div>
                        <small>Immediate Vault Cash</small>
                        <strong className="is-gold">+{activeState.immediatePayment} G</strong>
                      </div>
                      <div className="r3-metrics-divider" />
                      <div>
                        <small>Proposed Rate</small>
                        <span>{activeState.interestRate.toFixed(1)}%</span>
                      </div>
                      <div className="r3-metrics-divider" />
                      <div>
                        <small>Term Duration</small>
                        <span>{activeState.repaymentPeriod} Months</span>
                      </div>
                      <div className="r3-metrics-divider" />
                      <div>
                        <small>Principal Haircut</small>
                        <span className="is-danger">
                          -{Math.round(((activeBorrower.principal - activeState.immediatePayment) / activeBorrower.principal) * 100)}%
                        </span>
                      </div>
                    </div>

                    <button
                      className="lv-primary r3-dispatch-covenant-btn"
                      onClick={handleSendOffer}
                      disabled={isQuillWriting || isLocked || (stagedBorrowerIds.length >= 3 && !isCovenantSealed)}
                    >
                      <Send /> DISPATCH COVENANT OFFER
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

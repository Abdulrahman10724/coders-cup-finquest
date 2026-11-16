"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, ChevronRight, MessageSquare, Send } from "lucide-react";
import { borrowerNegotiationApi } from "@/lib/api/client";
import {
  galleons,
  isClosedSession,
  STATUS_LABEL,
  type BorrowerCard,
  type BorrowerScore,
  type BorrowerSession,
  type TeamScoreReport,
} from "./borrower-session";
import { writeBorrowerResult } from "./studio/state/borrowerResults";

export function BorrowerMessagingApp({
  onReturnToDashboard,
  onBackToDesk,
  isLocked = false,
  initialBorrowerId = null,
  chatOnly = false,
  approvedPrincipal = null,
}: {
  onReturnToDashboard: () => void;
  /** When chat opens from the envelope desk, return there instead of the inbox grid. */
  onBackToDesk?: () => void;
  isLocked?: boolean;
  /** Optional Round 3 borrower id (e.g. elara-vance) from a deep link / envelope. */
  initialBorrowerId?: string | null;
  /** Skip the messaging inbox grid — desk envelopes are the picker. */
  chatOnly?: boolean;
  /** Round 2 approved allocation for the dossier header (G). */
  approvedPrincipal?: number | null;
}) {
  const [cards, setCards] = useState<BorrowerCard[]>([]);
  const [report, setReport] = useState<TeamScoreReport | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(chatOnly ? initialBorrowerId : null);
  const [session, setSession] = useState<BorrowerSession | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [offer, setOffer] = useState({ total: "", immediate: "", installment: "", count: "0", date: "" });
  const threadRef = useRef<HTMLDivElement>(null);
  const autoOpenedRef = useRef<string | null>(null);
  const autoGreetedRef = useRef<string | null>(null);

  function goBack() {
    if (onBackToDesk) {
      onBackToDesk();
      return;
    }
    setSelectedId(null);
    setSession(null);
    setError("");
    void loadInbox();
  }

  function mirrorSeal(next: BorrowerSession) {
    if (next.status === "accepted") {
      writeBorrowerResult(next.borrower_id, {
        status: "finished",
        type: next.narrative_ending === "negative" ? "middle" : "good",
        immediateCash: next.score ? Number(next.score.collected_cash) : undefined,
        futureCommitted: next.score
          ? Number(next.score.committed_recovery) - Number(next.score.collected_cash)
          : undefined,
      });
    } else if (next.status === "rejected") {
      writeBorrowerResult(next.borrower_id, { status: "finished", type: "bad" });
    } else if (next.status !== "unopened") {
      writeBorrowerResult(next.borrower_id, { status: "in_progress" });
    }
  }

  async function loadInbox() {
    setLoading(true);
    setError("");
    try {
      const [inbox, scores] = await Promise.all([
        borrowerNegotiationApi.inbox(),
        borrowerNegotiationApi.scores().catch(() => null),
      ]);
      setCards(inbox.borrowers);
      setReport(scores);
      return inbox.borrowers;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "The borrower desk could not be opened.";
      setError(
        message.includes("not been released") || message.includes("not assigned") || message.includes("Round 2")
          ? `${message} Finalize Round 2 first so funded borrowers can be unlocked for recovery.`
          : message,
      );
      return [] as BorrowerCard[];
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadInbox();
  }, []);

  // Envelope / deep-link: open the funded borrower through the backend conversation API.
  // chatOnly skips waiting on the inbox grid — assignment is still enforced server-side.
  useEffect(() => {
    if (!initialBorrowerId || loading) return;
    if (autoOpenedRef.current === initialBorrowerId) return;

    if (chatOnly) {
      autoOpenedRef.current = initialBorrowerId;
      void openBorrower({
        borrower_id: initialBorrowerId,
        name: initialBorrowerId,
        business_name: "",
        personality_type: "",
        outstanding_debt: "0",
        status: "unopened",
        preview: "",
        initials: "?",
        accent: "#5e2323",
        closed: false,
      });
      return;
    }

    const match = cards.find((card) => card.borrower_id === initialBorrowerId);
    if (!match) {
      autoOpenedRef.current = initialBorrowerId;
      setError(
        "That borrower is not assigned to your team. Only positively funded Round 2 loans can be opened.",
      );
      return;
    }
    autoOpenedRef.current = initialBorrowerId;
    void openBorrower(match);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBorrowerId, loading, cards, chatOnly]);

  // Persist opening greeting + borrower reply as soon as the file is opened.
  useEffect(() => {
    if (!session || pending || isLocked) return;
    if (!session.can_greet) return;
    if (autoGreetedRef.current === session.borrower_id) return;
    autoGreetedRef.current = session.borrower_id;
    void run(() => borrowerNegotiationApi.greet(session.borrower_id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.borrower_id, session?.can_greet, pending, isLocked]);

  useEffect(() => {
    const node = threadRef.current;
    if (node && typeof node.scrollTo === "function") {
      node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
    }
  }, [session?.messages.length, pending]);

  async function run(action: () => Promise<BorrowerSession>) {
    if (isLocked) return;
    setPending(true);
    setError("");
    try {
      const next = await action();
      setSession(next);
      mirrorSeal(next);
      setConfirming(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The request could not be completed.");
    } finally {
      setPending(false);
    }
  }

  async function openBorrower(card: BorrowerCard) {
    setSelectedId(card.borrower_id);
    setSession(null);
    setConfirming(false);
    setError("");
    setPending(true);
    autoGreetedRef.current = null;
    try {
      const next = await borrowerNegotiationApi.open(card.borrower_id);
      setSession(next);
      mirrorSeal(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The correspondence could not be opened.");
    } finally {
      setPending(false);
    }
  }

  function submitOffer() {
    if (!session) return;
    const count = Number(offer.count);
    const date = count > 0 ? offer.date : null;
    if (!offer.total || !offer.immediate || Number(offer.total) <= 0) {
      setError("Enter a positive settlement total in Galleons.");
      return;
    }
    if (count > 0 && !date) {
      setError("Choose the first future payment date.");
      return;
    }
    if (!confirming) {
      setConfirming(true);
      setError("");
      return;
    }
    void run(() =>
      borrowerNegotiationApi.offer(session.borrower_id, {
        total_repayment: offer.total,
        immediate_payment: offer.immediate,
        installment_amount: count > 0 ? offer.installment || "0" : "0",
        installment_count: count,
        first_payment_date: date,
      }),
    );
  }

  if (selectedId && !session) {
    return (
      <section className="r3-borrower-chat-screen" aria-label="Borrower correspondence">
        <header className="r3-chat-header">
          <button className="r3-back-inbox-btn" onClick={goBack}>
            <ArrowLeft /> BACK TO BORROWERS
          </button>
        </header>
        {error ? (
          <div className="r3-neg-error" role="alert">
            <p>{error}</p>
            <button type="button" className="r3-return-dash-btn" onClick={goBack}>
              Return to envelopes
            </button>
          </div>
        ) : (
          <p className="r3-neg-note">Opening correspondence…</p>
        )}
      </section>
    );
  }

  if (!chatOnly && (!selectedId || !session)) {
    return (
      <section className="r3-borrower-inbox-screen" aria-label="Borrower Communication Inbox">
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
            <span>
              <strong>{cards.length}</strong> assigned
            </span>
            <span className="r3-inbox-legend-sep">|</span>
            <span>
              <strong>{report?.scored_borrowers ?? 0}</strong> scored
            </span>
            <span className="r3-inbox-legend-sep">|</span>
            <span>
              Average{" "}
              <strong>
                {report?.average_final_score ? Number(report.average_final_score).toFixed(2) : "—"}
              </strong>
            </span>
          </div>
        </header>
        {isLocked && (
          <div className="r3-track-locked-banner">
            Borrower recovery is locked. Open a file to read the recorded outcome.
          </div>
        )}
        {error && (
          <div className="r3-neg-error" role="alert">
            <p>{error}</p>
            <button type="button" className="r3-return-dash-btn" onClick={() => void loadInbox()}>
              Retry borrower desk
            </button>
          </div>
        )}
        {loading ? (
          <p className="r3-neg-note">Confirming positively funded Round 2 borrowers…</p>
        ) : (
          <div className="r3-inbox-grid">
            {!error && cards.length === 0 && (
              <p className="r3-neg-note">
                No borrowers received a positive Round 2 allocation. The recovery desk stays empty until a
                finalized contract funds at least one borrower.
              </p>
            )}
            {cards.map((card) => (
              <button
                key={card.borrower_id}
                className={`r3-inbox-card${card.closed ? " is-sealed" : ""}`}
                onClick={() => void openBorrower(card)}
              >
                <span className="r3-borrower-avatar" style={{ background: card.accent }}>
                  {card.initials}
                </span>
                <span className="r3-inbox-card-content">
                  <span className="r3-inbox-card-top-line">
                    <span>
                      <h4>{card.name}</h4>
                      <small className="r3-inbox-personality">
                        {card.business_name} · {card.personality_type}
                      </small>
                    </span>
                    <strong className="r3-inbox-principal">{galleons(card.outstanding_debt)}</strong>
                  </span>
                  <p className="r3-inbox-preview-text">{card.preview}</p>
                  <span className="r3-inbox-bottom-line">
                    <span
                      className={
                        card.status === "accepted"
                          ? "r3-sealed-badge"
                          : card.status === "rejected"
                            ? "r3-pending-badge"
                            : "r3-active-badge"
                      }
                    >
                      {card.status === "accepted" && <CheckCircle2 />} {STATUS_LABEL[card.status]}
                    </span>
                    <span className="r3-open-link">
                      Open Correspondence <ChevronRight />
                    </span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    );
  }

  if (!session) {
    return (
      <section className="r3-borrower-chat-screen" aria-label="Borrower correspondence">
        <header className="r3-chat-header">
          <button className="r3-back-inbox-btn" onClick={goBack}>
            <ArrowLeft /> BACK TO BORROWERS
          </button>
        </header>
        {error ? <p className="r3-neg-error" role="alert">{error}</p> : <p className="r3-neg-note">Opening correspondence…</p>}
      </section>
    );
  }

  const scoreForCard =
    report?.borrowers.find((item) => item.borrower_id === session.borrower_id)?.score ?? session.score;
  const approvedDisplay =
    session.approved_principal != null
      ? galleons(session.approved_principal)
      : approvedPrincipal != null
        ? galleons(approvedPrincipal)
        : null;
  const newestSeq = session.messages.length ? session.messages[session.messages.length - 1].seq : null;
  const closed = isClosedSession(session);
  const investigationLabel =
    session.questions_asked >= 3 || !session.investigation_open
      ? session.status === "offer_stage" || session.status === "negotiating" || closed
        ? "Investigation completed"
        : session.questions_asked >= 3
          ? "Investigation completed — proceed to offer"
          : "Investigation closed"
      : `${session.questions_remaining} question${session.questions_remaining === 1 ? "" : "s"} available (${3 - session.questions_asked} of 3 remaining)`;

  return (
    <section className="r3-borrower-chat-screen" aria-label="Borrower correspondence">
      <header className="r3-chat-header">
        <div className="r3-chat-header-left">
          <button className="r3-back-inbox-btn" onClick={goBack}>
            <ArrowLeft /> BACK TO BORROWERS
          </button>
          <div className="r3-chat-active-profile">
            <span
              className="r3-small-avatar"
              style={{ background: session.accent, borderColor: session.accent }}
            >
              {session.initials}
            </span>
            <div className="r3-profile-headings">
              <div className="r3-name-row">
                <h3>{session.name}</h3>
                <span className="r3-debtor-id-pill">{session.personality_type}</span>
              </div>
              <div className="r3-chat-status-line">
                <span className="r3-pulse-dot" /> {STATUS_LABEL[session.status]} · {session.business_name}
              </div>
            </div>
          </div>
        </div>
        <div className="r3-chat-header-right">
          <div className="r3-debt-indicator-box">
            <small>Outstanding</small>
            <strong>{galleons(session.outstanding_debt)}</strong>
          </div>
          {approvedDisplay && (
            <div className="r3-debt-indicator-box">
              <small>Round 2 approved</small>
              <strong>{approvedDisplay}</strong>
            </div>
          )}
          <button className="r3-return-dash-btn" onClick={onReturnToDashboard}>
            RETURN TO DASHBOARD
          </button>
        </div>
      </header>
      <div className="r3-single-conversation-workspace">
        <div className="r3-parchment-sheet-container">
          <div className="r3-parchment-sheet-header">
            <div className="r3-sheet-crest-rule">
              <span className="r3-crest-line" />
              <span className="r3-crest-emblem">Gringotts Recovery Docket</span>
              <span className="r3-crest-line" />
            </div>
            <div className="r3-sheet-meta-bar">
              <span>
                File <strong>{session.borrower_id}</strong>
              </span>
              <span>
                Tone <strong>{session.tone ?? session.personality_type}</strong>
              </span>
            </div>
            {session.profile && <p className="r3-neg-note">{session.profile}</p>}
          </div>
          <div className="r3-correspondence-thread" ref={threadRef}>
            {session.messages.length === 0 && (
              <p className="r3-neg-note">Opening the sealed correspondence with the bank greeting…</p>
            )}
            {session.messages.map((message) => {
              const isBank = message.sender === "bank";
              const isBorrower = message.sender === "borrower";
              const entryClass = isBank
                ? "r3-correspondence-entry is-bank-entry"
                : isBorrower
                  ? "r3-correspondence-entry is-borrower-entry"
                  : "r3-correspondence-entry is-bank-entry";
              return (
                <article
                  key={message.seq}
                  className={`${entryClass}${message.seq === newestSeq ? " is-newest-ink" : ""}`}
                >
                  <div className="r3-entry-header">
                    <span className="r3-entry-author">
                      {isBank
                        ? "Gringotts Recovery"
                        : message.sender === "system"
                          ? "Record"
                          : session.name}
                    </span>
                    <time className="r3-entry-time">
                      {message.created_at
                        ? new Date(message.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : ""}
                    </time>
                  </div>
                  <div className="r3-entry-body">
                    <p>{message.body}</p>
                  </div>
                  {isBorrower && (
                    <div className="r3-entry-signature">— {session.name}, {session.business_name}</div>
                  )}
                </article>
              );
            })}
            {pending && (
              <div className="r3-quill-indicator-row">
                <MessageSquare className="r3-quill-icon" />
                {session.name} is writing…
              </div>
            )}
          </div>
          {session.counteroffer && (
            <div className="r3-counteroffer-codicil-card">
              <div className="r3-counteroffer-head">
                <span className="eyebrow">COUNTEROFFER</span>
                <h4>{galleons(session.counteroffer.total_repayment)}</h4>
              </div>
              <div className="r3-counteroffer-terms-grid">
                <div>
                  <small>Now</small>
                  <strong>{galleons(session.counteroffer.immediate_payment)}</strong>
                </div>
                <div>
                  <small>Instalments</small>
                  <strong>
                    {session.counteroffer.installment_count} ×{" "}
                    {galleons(session.counteroffer.installment_amount)}
                  </strong>
                </div>
                <div>
                  <small>First date</small>
                  <strong>{session.counteroffer.first_payment_date}</strong>
                </div>
              </div>
            </div>
          )}
          {session.shared_liquidity ? (
            <p className="r3-neg-note">
              Shared liquidity {galleons(session.shared_liquidity.available_liquidity)}. Only an accepted
              immediate payment is credited. Scheduled instalments stay commitments.
            </p>
          ) : null}
          {session.score && <ScorePanel score={session.score} payments={session.scheduled_payments} />}
          {!scoreForCard && session.score === null && session.status === "accepted" && (
            <p className="r3-neg-note">The agreement is recorded. The score will appear with the outcome.</p>
          )}
        </div>
        <div className="r3-negotiation-instrument-drawer">
          {error && (
            <p className="r3-neg-error" role="alert">
              {error}
            </p>
          )}
          {isLocked && (
            <div className="r3-chat-locked-notice">This station is locked. The correspondence is read only.</div>
          )}
          {session.can_greet && (
            <button
              className="r3-choice-card"
              disabled={pending || isLocked}
              onClick={() => void run(() => borrowerNegotiationApi.greet(session.borrower_id))}
            >
              <Send /> Send Greeting
            </button>
          )}
          {session.can_choose && (
            <div className="r3-dialogue-prompt-box">
              <div className="r3-dialogue-prompt-title">
                <MessageSquare />
                <span>CHOOSE A RESPONSE</span>
              </div>
              <div className="r3-dialogue-choices-row">
                {session.choices.map((choice, index) => (
                  <button
                    key={choice.choice_id}
                    className="r3-choice-card"
                    disabled={pending || isLocked}
                    onClick={() =>
                      void run(() => borrowerNegotiationApi.choose(session.borrower_id, choice.choice_id))
                    }
                  >
                    <div className="r3-choice-num">{index + 1}</div>
                    <div className="r3-choice-text">
                      <p>{choice.text}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
          {(session.can_ask || session.can_proceed) && (
            <div className="r3-neg-questions">
              <p>
                Investigation: {investigationLabel}. Same six questions for every borrower — at most three
                distinct asks.
              </p>
              {session.can_ask &&
                session.available_questions.map((question) => (
                  <button
                    key={question.question_id}
                    className="r3-choice-card"
                    disabled={pending || isLocked || session.questions_remaining <= 0}
                    onClick={() =>
                      void run(() => borrowerNegotiationApi.ask(session.borrower_id, question.question_id))
                    }
                  >
                    {question.prompt}
                  </button>
                ))}
              {session.can_proceed && (
                <button
                  className="lv-primary"
                  disabled={pending || isLocked}
                  onClick={() => void run(() => borrowerNegotiationApi.proceed(session.borrower_id))}
                >
                  {session.questions_asked >= 3
                    ? "Investigation complete — proceed to formal offer"
                    : "Finish investigation and proceed to formal offer"}
                </button>
              )}
            </div>
          )}
          {session.can_offer && (
            <form
              className="r3-neg-offer"
              onSubmit={(event) => {
                event.preventDefault();
                submitOffer();
              }}
            >
              <p>
                One formal settlement offer for {session.name}. Outstanding{" "}
                {galleons(session.outstanding_debt)}
                {approvedDisplay ? ` · Round 2 approved ${approvedDisplay}` : ""}.
              </p>
              <label>
                Total repayment (G)
                <input
                  inputMode="decimal"
                  value={offer.total}
                  onChange={(event) => {
                    setOffer({ ...offer, total: event.target.value });
                    setConfirming(false);
                  }}
                />
              </label>
              <label>
                Immediate payment (G)
                <input
                  inputMode="decimal"
                  value={offer.immediate}
                  onChange={(event) => {
                    setOffer({ ...offer, immediate: event.target.value });
                    setConfirming(false);
                  }}
                />
              </label>
              <label>
                Instalment amount (G)
                <input
                  inputMode="decimal"
                  value={offer.installment}
                  onChange={(event) => {
                    setOffer({ ...offer, installment: event.target.value });
                    setConfirming(false);
                  }}
                />
              </label>
              <label>
                Number of instalments
                <input
                  inputMode="numeric"
                  value={offer.count}
                  onChange={(event) => {
                    setOffer({ ...offer, count: event.target.value });
                    setConfirming(false);
                  }}
                />
              </label>
              <label>
                First payment date
                <input
                  type="date"
                  value={offer.date}
                  onChange={(event) => {
                    setOffer({ ...offer, date: event.target.value });
                    setConfirming(false);
                  }}
                />
              </label>
              {confirming && (
                <p className="r3-neg-note">
                  Confirm {offer.total} G total, with {offer.immediate} G now. This cannot be replaced.
                </p>
              )}
              <button className="lv-primary" type="submit" disabled={pending || isLocked}>
                {confirming ? "Submit the formal offer" : "Review offer"}
              </button>
            </form>
          )}
          {session.can_negotiate && (
            <div className="r3-dialogue-prompt-box">
              <div className="r3-dialogue-prompt-title">
                <span>
                  NEGOTIATION OPPORTUNITY {session.negotiation_turns_used + 1} OF 2
                </span>
              </div>
              <div className="r3-dialogue-choices-row">
                {session.negotiation_choices.map((choice) => (
                  <button
                    key={choice.choice_id}
                    className="r3-choice-card"
                    disabled={pending || isLocked}
                    onClick={() =>
                      void run(() =>
                        borrowerNegotiationApi.negotiate(session.borrower_id, choice.choice_id),
                      )
                    }
                  >
                    <div className="r3-choice-text">
                      <p>{choice.text}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ScorePanel({
  score,
  payments,
}: {
  score: BorrowerScore;
  payments: BorrowerSession["scheduled_payments"];
}) {
  const rows = [
    ["Financial recovery", score.financial_recovery, score.breakdown.weights.financial_recovery],
    ["Deal quality", score.deal_quality, score.breakdown.weights.deal_quality],
    ["Negotiation", score.negotiation_effectiveness, score.breakdown.weights.negotiation_effectiveness],
  ] as const;
  return (
    <section className="r3-score-panel" aria-label="Score breakdown">
      <header>
        <span className="eyebrow">{score.narrative_ending ?? "closed"} ending</span>
        <h3>Final score {Number(score.final_score).toFixed(2)}</h3>
      </header>
      <p>
        Collected now {galleons(score.collected_cash)}. Committed in total{" "}
        {galleons(score.committed_recovery)}. Future instalments below are promises, not cash already in
        the vault.
      </p>
      <ul>
        {rows.map(([label, points, weight]) => (
          <li key={label}>
            <span>
              {label} · {Number(weight) * 100}%{" "}
            </span>
            <strong>{Number(points).toFixed(2)}</strong>
          </li>
        ))}
      </ul>
      {payments.length > 0 && (
        <ol>
          {payments.map((payment) => (
            <li key={payment.sequence_no}>
              {payment.due_date}: {galleons(payment.amount)} scheduled
            </li>
          ))}
        </ol>
      )}
      <ul className="r3-score-notes">
        {score.breakdown.financial_recovery.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
        {score.breakdown.deal_quality.checks.map((check) => (
          <li key={check.check}>{check.note}</li>
        ))}
        {score.breakdown.negotiation_effectiveness.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
        {score.breakdown.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </section>
  );
}

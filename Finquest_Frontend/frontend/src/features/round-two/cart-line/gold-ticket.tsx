"use client";

import { memo, useId, useState } from "react";
import { Paperclip } from "lucide-react";
import type { RoundTwoBorrower, RoundTwoScenario, TreasuryEvidence } from "@/types/api";
import { EvidenceTag } from "../treasury-primitives";
import { useDraftField, type DraftStore } from "./draft-store";
import { formatAmount } from "./money";
import { AMOUNT_PATTERN, ceilingFor, floorFor } from "./validation";

function AllocationField({ store, borrower, scenario, disabled, problem, problemValue }: {
  store: DraftStore; borrower: RoundTwoBorrower; scenario: RoundTwoScenario; disabled: boolean; problem?: string; problemValue?: string;
}) {
  const value = useDraftField(store, (s) => s.allocations[borrower.key] ?? "0");
  const id = useId();
  const formatInvalid = Boolean(value) && !AMOUNT_PATTERN.test(value);
  // A backend error stays visible until the amount it was about is changed.
  const message = formatInvalid ? "Enter a non-negative amount with at most four decimal places." : problem && (problemValue === undefined || problemValue === value) ? problem : undefined;
  const unit = scenario.currency_unit;
  return <div className="r2-ticket-amount">
    <label htmlFor={id}>Proposed allocation</label>
    <div className="r2-ticket-input">
      <input
        id={id} inputMode={scenario.amount_policy === "integer" ? "numeric" : "decimal"} autoComplete="off"
        aria-label={`Allocation for ${borrower.name}`} value={value} disabled={disabled}
        aria-invalid={Boolean(message)} aria-describedby={message ? `${id}-error` : `${id}-rules`}
        onChange={(event) => store.setAllocation(borrower.key, event.target.value.trim())}
      />
      <b>{unit}</b>
    </div>
    <p id={`${id}-rules`} className="r2-ticket-rules">
      Allowed: 0{floorFor(borrower, scenario) !== "0" ? `, or ${floorFor(borrower, scenario)}` : ""} up to {ceilingFor(borrower, scenario)} {unit}
      {scenario.amount_policy === "integer" ? " · whole numbers" : ""}{scenario.allow_partial ? "" : " · all-or-nothing"}
    </p>
    {message ? <p id={`${id}-error`} className="r2-ticket-error" role="alert">{message}</p> : null}
  </div>;
}

function Justification({ store, disabled }: { store: DraftStore; disabled: boolean }) {
  const value = useDraftField(store, (s) => s.justification);
  return <label className="r2-ticket-note">Contract justification
    <textarea value={value} disabled={disabled} maxLength={20000} rows={3}
      placeholder="Explain the decision using released evidence."
      onChange={(event) => store.setJustification(event.target.value)}/>
  </label>;
}

function EvidencePicker({ store, evidence, borrowerKey, disabled }: { store: DraftStore; evidence: TreasuryEvidence[]; borrowerKey: string; disabled: boolean }) {
  const attached = useDraftField(store, (s) => s.evidence);
  const [open, setOpen] = useState(false);
  const relevant = evidence.filter((item) => !item.subject_key || item.subject_key === borrowerKey);
  const attachedHere = attached.filter((id) => relevant.some((item) => item.id === id)).length;
  return <div className="r2-ticket-evidence">
    <button type="button" className="r2-link-button" aria-expanded={open} onClick={() => setOpen((v) => !v)} disabled={!relevant.length}>
      <Paperclip aria-hidden="true"/> Evidence attached · {attachedHere} of {relevant.length} for this station
    </button>
    {open ? <fieldset disabled={disabled}>
      <legend className="sr-only">Attach released evidence to the contract</legend>
      {relevant.map((item) => <label key={item.id} className="r2-evidence-row">
        <input type="checkbox" checked={attached.includes(item.id)} onChange={() => store.toggleEvidence(item.id)}/>
        <span>{item.title}<small>{item.provenance}</small></span>
        <EvidenceTag status={item.verification_status} provenance={item.provenance}/>
      </label>)}
    </fieldset> : null}
    {!relevant.length ? <p className="r2-ticket-rules">No evidence has been released for this station.</p> : null}
  </div>;
}

export const GoldTicket = memo(function GoldTicket({ store, borrower, scenario, savedShortfall, evidence, disabled, borrowerProblem, problemValue, totalProblem }: {
  store: DraftStore; borrower: RoundTwoBorrower; scenario: RoundTwoScenario; savedShortfall?: string;
  evidence: TreasuryEvidence[]; disabled: boolean; borrowerProblem?: string; problemValue?: string; totalProblem?: string;
}) {
  const unit = scenario.currency_unit;
  return <section className="r2-ticket" aria-labelledby="r2-ticket-title">
    <header>
      <span className="eyebrow">Gold ticket · {disabled ? "sealed contract" : "loan contract draft"}</span>
      <h2 id="r2-ticket-title">{borrower.name}</h2>
      <dl>
        <div><dt>Requested</dt><dd>{formatAmount(borrower.requested_amount)} {unit}</dd></div>
        <div><dt>Saved shortfall</dt><dd>{savedShortfall != null ? `${formatAmount(savedShortfall)} ${unit}` : "—"}</dd></div>
      </dl>
    </header>
    <AllocationField store={store} borrower={borrower} scenario={scenario} disabled={disabled} problem={borrowerProblem} problemValue={problemValue}/>
    {totalProblem ? <p className="r2-ticket-error" role="alert">{totalProblem}</p> : null}
    <Justification store={store} disabled={disabled}/>
    <EvidencePicker store={store} evidence={evidence} borrowerKey={borrower.key} disabled={disabled}/>
    <p className="r2-ticket-foot">{disabled ? "Sealed contract · read-only." : "Provisional until saved. The backend validates every amount."}</p>
  </section>;
});

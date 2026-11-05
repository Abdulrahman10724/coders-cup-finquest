"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { RoundTwoDraft, RoundTwoScenario } from "@/types/api";
import { formatAmount } from "./money";

/** Two steps: review the saved lines, then confirm that sealing cannot be undone. */
export function FinalizeDialog({ open, scenario, draft, busy, onCancel, onConfirm }: {
  open: boolean; scenario: RoundTwoScenario; draft: RoundTwoDraft; busy: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const unit = scenario.currency_unit;
  const close = () => { setStep(1); onCancel(); };
  return <Dialog open={open} onOpenChange={(next) => { if (!next && !busy) close(); }}>
    <DialogContent className="r2-finalize">
      {step === 1 ? <>
        <span className="eyebrow">Step 1 of 2 · Review</span>
        <DialogTitle>Review the saved contract</DialogTitle>
        <DialogDescription>These are the amounts in saved draft revision {draft.revision}. Unsaved edits are never sealed.</DialogDescription>
        <table className="r2-finalize-lines">
          <thead><tr><th scope="col">Station</th><th scope="col">Requested</th><th scope="col">Allocated</th><th scope="col">Shortfall</th></tr></thead>
          <tbody>{scenario.borrowers.map((b) => <tr key={b.key}>
            <th scope="row">{b.name}</th>
            <td>{formatAmount(b.requested_amount)} {unit}</td>
            <td>{formatAmount(draft.allocations[b.key] ?? "0")} {unit}</td>
            <td>{formatAmount(draft.calculations.borrower_shortfalls[b.key])} {unit}</td>
          </tr>)}</tbody>
          <tfoot><tr><th scope="row">Total</th><td/><td>{formatAmount(draft.calculations.total_allocated)} {unit}</td><td/></tr></tfoot>
        </table>
        {!draft.justification.trim() ? <p className="r2-ticket-error">A written justification is required before the contract can be sealed.</p> : null}
        <div className="r2-finalize-actions">
          <button type="button" className="button button-ghost" onClick={close}>Cancel</button>
          <button type="button" className="button button-outline" onClick={() => setStep(2)} disabled={!draft.justification.trim()}>Continue</button>
        </div>
      </> : <>
        <span className="eyebrow">Step 2 of 2 · Seal</span>
        <DialogTitle>Seal this contract permanently?</DialogTitle>
        <DialogDescription>Sealing cannot be undone. After this, the ledger, every gold ticket and the carts become read-only for your whole team.</DialogDescription>
        <div className="r2-finalize-actions">
          <button type="button" className="button button-ghost" onClick={() => setStep(1)} disabled={busy}>Back</button>
          <button type="button" className="button button-gold" onClick={onConfirm} disabled={busy}>{busy ? "Sealing…" : "Seal the contract"}</button>
        </div>
      </>}
    </DialogContent>
  </Dialog>;
}

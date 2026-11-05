"use client";

import { memo, useEffect, useState } from "react";
import { FileCheck2, RotateCw, Save } from "lucide-react";
import type { RoundTwoContract, RoundTwoDraft, RoundTwoScenario } from "@/types/api";
import { Art, SvgArt, vaultLevel } from "./art";
import { useDraftField, type DraftStore } from "./draft-store";
import { formatAmount, formatUnits, ratio, sumUnits, toUnits, ZERO } from "./money";

/** Two stacked vault images; the new level fades in over ~400 ms (opacity only). */
function VaultCart({ level }: { level: ReturnType<typeof vaultLevel> }) {
  const [shown, setShown] = useState({ current: level, previous: level });
  if (shown.current !== level) setShown({ current: level, previous: shown.current });
  useEffect(() => {
    if (shown.previous === shown.current) return;
    const timer = window.setTimeout(() => setShown((s) => ({ ...s, previous: s.current })), 420);
    return () => window.clearTimeout(timer);
  }, [shown]);
  return <div className="r2-vault-cart" aria-hidden="true">
    {shown.previous !== shown.current ? <Art key={shown.previous} name={shown.previous} className="r2-vault-img is-leaving"/> : null}
    <Art key={shown.current} name={shown.current} className={shown.previous !== shown.current ? "r2-vault-img is-entering" : "r2-vault-img"}/>
  </div>;
}

function StripRow({ store, borrowerKey, name, saved, unit, flagged }: { store: DraftStore; borrowerKey: string; name: string; saved: string; unit: string; flagged: boolean }) {
  const local = useDraftField(store, (s) => s.allocations[borrowerKey] ?? saved);
  const edited = local !== saved;
  return <li className={flagged ? "has-problem" : undefined}>
    <span>{name}</span>
    <strong>{formatAmount(local)} {unit}</strong>
    <small>{flagged ? "Needs correction" : edited ? "Unsaved" : "Saved"}</small>
  </li>;
}

function SaveState({ store, contract }: { store: DraftStore; contract?: RoundTwoContract }) {
  const dirty = useDraftField(store, (s) => s.dirty);
  if (contract) return <p className="r2-state is-sealed"><SvgArt name="ui/seal-sealed" className="r2-state-seal"/>Sealed contract · read-only</p>;
  return dirty
    ? <p className="r2-state is-dirty"><SvgArt name="ui/seal-draft" className="r2-state-seal"/>Unsaved edits · totals below are <b>out of date</b></p>
    : <p className="r2-state is-saved"><SvgArt name="ui/seal-saved" className="r2-state-seal"/>Saved and validated by the backend</p>;
}

function Actions({ store, contract, saveBusy, finalizeBusy, onSave, onFinalize }: {
  store: DraftStore; contract?: RoundTwoContract; saveBusy: boolean; finalizeBusy: boolean; onSave: () => void; onFinalize: () => void;
}) {
  const dirty = useDraftField(store, (s) => s.dirty);
  if (contract) return null;
  return <div className="r2-ledger-actions">
    <button type="button" className="button button-gold" disabled={saveBusy} onClick={onSave}>
      <Save aria-hidden="true"/>{saveBusy ? "Saving…" : "Save & validate"}
    </button>
    <button type="button" className="button button-outline" disabled={finalizeBusy || dirty} onClick={onFinalize}
      aria-describedby={dirty ? "r2-finalize-hint" : undefined}>
      <FileCheck2 aria-hidden="true"/>{finalizeBusy ? "Sealing…" : "Finalize"}
    </button>
    {dirty ? <p id="r2-finalize-hint" className="r2-hint">Save your edits before finalizing.</p> : null}
  </div>;
}

function Seal({ contract, scenario }: { contract: RoundTwoContract; scenario: RoundTwoScenario }) {
  const names = Object.fromEntries(scenario.borrowers.map((b) => [b.key, b.name]));
  return <section className="r2-seal" aria-labelledby="r2-seal-title">
    <SvgArt name="ui/seal-sealed" className="r2-seal-mark"/>
    <div>
      <h3 id="r2-seal-title">Contract sealed</h3>
      <p><time dateTime={contract.finalized_at}>{new Date(contract.finalized_at).toLocaleString()}</time> · draft revision {contract.draft_revision}</p>
    </div>
    <ul>{contract.lines.map((line) => <li key={line.borrower_key}>
      <span>{names[line.borrower_key] ?? line.borrower_key}</span>
      <strong>{formatAmount(line.approved_amount)} {contract.currency_unit}</strong>
      <small>of {formatAmount(line.requested_amount)} requested</small>
    </li>)}</ul>
    <p className="r2-hint">Evaluation is {contract.evaluation_status}. A sealed contract cannot be changed.</p>
  </section>;
}

export const Ledger = memo(function Ledger({ scenario, draft, contract, store, problemKeys, saveBusy, finalizeBusy, onSave, onFinalize, conflict, onReload }: {
  scenario: RoundTwoScenario; draft: RoundTwoDraft; contract?: RoundTwoContract; store: DraftStore; problemKeys: string[];
  saveBusy: boolean; finalizeBusy: boolean; onSave: () => void; onFinalize: () => void; conflict?: string; onReload: () => void;
}) {
  const unit = scenario.currency_unit;
  const requested = sumUnits(scenario.borrowers.map((b) => b.requested_amount));
  const lendable = (toUnits(scenario.treasury_amount) ?? ZERO) - (toUnits(scenario.reserve_requirement) ?? ZERO);
  const uncovered = requested > lendable ? requested - lendable : ZERO;
  const totals = contract
    ? { allocated: contract.total_allocated, remaining: contract.remaining_treasury }
    : { allocated: draft.calculations.total_allocated, remaining: draft.calculations.remaining_treasury };
  const level = vaultLevel(ratio(totals.remaining, scenario.treasury_amount));

  return <aside className="r2-ledger" aria-label="Treasury ledger">
    <header>
      <span className="eyebrow">Official treasury</span>
      <h2>{formatAmount(scenario.treasury_amount)} {unit}</h2>
    </header>
    <VaultCart level={level}/>
    <p className="r2-vault-caption">Vault after the saved allocation: <b>{formatAmount(totals.remaining)} {unit}</b> remain</p>

    <p className="r2-headline">
      <strong>{formatUnits(requested)} {unit} requested · {formatUnits(lendable)} {unit} can be lent · {formatUnits(uncovered)} {unit} cannot be covered</strong>
      <small>Arithmetic on the official figures (treasury {formatAmount(scenario.treasury_amount)} − reserve {formatAmount(scenario.reserve_requirement)}). Not a recommendation.</small>
    </p>

    {conflict ? <div className="r2-conflict" role="alert">
      <p>{conflict}</p>
      <button type="button" className="button button-outline" onClick={onReload}><RotateCw aria-hidden="true"/> Reload the ledger</button>
      <small>Reloading replaces your unsaved edits with the latest saved draft.</small>
    </div> : null}

    <section aria-labelledby="r2-strip-title">
      <h3 id="r2-strip-title" className="r2-ledger-heading">Allocations by station</h3>
      <ul className="r2-strip">{scenario.borrowers.map((b) => <StripRow key={b.key} store={store} borrowerKey={b.key} name={b.name}
        saved={contract?.lines.find((l) => l.borrower_key === b.key)?.approved_amount ?? draft.allocations[b.key] ?? "0"} unit={unit} flagged={problemKeys.includes(b.key)}/>)}</ul>
    </section>

    <SaveState store={store} contract={contract}/>
    <dl className="r2-totals">
      <div><dt>Saved allocation</dt><dd>{formatAmount(totals.allocated)} {unit}</dd></div>
      <div><dt>Saved remaining</dt><dd>{formatAmount(totals.remaining)} {unit}</dd></div>
      <div><dt>Required reserve</dt><dd>{formatAmount(scenario.reserve_requirement)} {unit}</dd></div>
      <div><dt>Draft revision</dt><dd>{draft.revision}</dd></div>
    </dl>
    <Actions store={store} contract={contract} saveBusy={saveBusy} finalizeBusy={finalizeBusy} onSave={onSave} onFinalize={onFinalize}/>
    {contract ? <Seal contract={contract} scenario={scenario}/> : null}
  </aside>;
});

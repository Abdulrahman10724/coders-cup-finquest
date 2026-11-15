import { Fingerprint, LockKeyhole, ShieldCheck } from "lucide-react";
import { BankSeal } from "@/components/brand";
import type { Scene } from "./scenes";

export function StoryArtifact({ scene }: { scene: Scene }) {
  if (scene.visual === "vault") return <div className="vault-inscription" aria-hidden="true"><span>Gringotts</span><small>Trust, kept under lock and key.</small></div>;
  if (scene.visual === "ledger") return <div className="artifact ledger-artifact" aria-label="Illustrative ledger showing duplicate, missing, and mismatched entries">
    <div className="artifact-header"><BankSeal /><span>Gringotts<br /><small>Transfer register</small></span><span className="artifact-stamp">Under review</span></div>
    <div className="ledger-row ledger-heading"><span>Reference</span><span>Entry</span><span>Finding</span></div>
    {[['A–017', 'Vault transfer', 'Duplicate'], ['A–017', 'Vault transfer', 'Duplicate'], ['A–024', 'Account balance', 'Mismatch'], ['A–031', 'Transfer date', 'Missing']].map((row, i) => <div className="ledger-row" key={i}><span>{row[0]}</span><span>{row[1]}</span><span>{row[2]}</span></div>)}
    <p className="handwritten-note">These entries cannot all be true.</p><small className="artifact-disclaimer">Story illustration · not competition data</small>
  </div>;
  if (scene.visual === "evidence") return <div className="artifact evidence-artifact">
    <span className="document-label">Confidential investigation note</span><Fingerprint size={47} strokeWidth={1} className="document-symbol" aria-hidden="true" /><h2>A common thread</h2><p>Unusual transfers.<br />Recurring counterparties.<br />The same name, again.</p><div className="evidence-name">Morsmordre Holdings</div><p className="signature">Hermione Granger</p><small>Gringotts financial investigation</small>
  </div>;
  if (scene.visual === "letter") return <div className="artifact letter-artifact"><span className="document-label">To the appointed investigators</span><h2>Your judgment<br />is needed.</h2><p>There is more at stake here than gold. Follow the evidence with care. Remember whom this bank exists to protect.</p><p className="signature">Albus Dumbledore</p><div className="wax-seal"><BankSeal /></div></div>;
  if (scene.visual === "threat") return <div className="threat-artifact"><div className="threat-orbit" aria-hidden="true"><span /><span /><span /><LockKeyhole size={52} strokeWidth={1} /></div><p>One hidden network.<br />An entire economy at risk.</p><small>Control the flow. Control the world.</small></div>;
  return <div className="invitation-artifact"><div className="invitation-seal"><ShieldCheck size={62} strokeWidth={1} aria-hidden="true" /></div><span className="document-label">Your first assignment</span><h2>The Cursed<br />Ledger</h2><p>Observe. Analyze. Uncover.</p><div className="invitation-rule" /><small>Gringotts Financial Investigators</small></div>;
}

import Link from "next/link";
import { RotateCcw, X } from "lucide-react";
import type { JourneyScene } from "../types/journey";

function chapterLabel(scene: JourneyScene) {
  if (scene.compartment) return `C${String(scene.compartment).padStart(2, "0")} — EVIDENCE COMPARTMENT`;
  if (scene.station) return `${String(scene.station).padStart(2, "0")} — BORROWER STATION`;
  if (scene.kind === "treasury") return "TREASURY — CONTRACT REVIEW";
  return "ROUND II — THE FIRST PETITION";
}

export function CinematicHUD({ scene, index, total, onReset }: { scene: JourneyScene; index: number; total: number; onReset: () => void }) {
  return <header className="r2c-hud">
    <div className="r2c-hud-identity">
      <strong>FINQUEST</strong>
      <span>VAULTBOUND EXPRESS&nbsp; / &nbsp;ROUND II</span>
      <b>{chapterLabel(scene)}</b>
      <em aria-label={`Journey scene ${index + 1} of ${total}`}>{String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}</em>
    </div>
    <nav aria-label="Cinematic actions">
      <button type="button" onClick={onReset}><RotateCcw aria-hidden="true"/>Replay</button>
      <Link href="/round-2">Workspace</Link>
      <Link className="r2c-close" href="/dashboard" aria-label="Close journey and return to dashboard"><X aria-hidden="true"/></Link>
    </nav>
  </header>;
}

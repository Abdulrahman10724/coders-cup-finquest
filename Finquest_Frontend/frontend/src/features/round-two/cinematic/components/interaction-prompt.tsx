import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { SceneContent } from "../scenes/scene-content";
import type { JourneyScene } from "../types/journey";

export function InteractionPrompt({ scene, canPrevious, canNext, final, onPrevious, onNext }: { scene: JourneyScene; canPrevious: boolean; canNext: boolean; final: boolean; onPrevious: () => void; onNext: () => void }) {
  return <footer className="r2c-controls">
    <SceneContent scene={scene}/>
    <div className="r2c-control-actions">
      <button className="r2c-back" type="button" onClick={onPrevious} disabled={!canPrevious}><ArrowLeft aria-hidden="true"/>Back</button>
      {final
        ? <Link href="/round-2">Open workspace <ArrowRight aria-hidden="true"/></Link>
        : <button className="is-primary" type="button" onClick={onNext} disabled={!canNext}>Continue <ArrowRight aria-hidden="true"/></button>}
    </div>
  </footer>;
}

import type { JourneyScene } from "../types/journey";

export function SceneContent({ scene }: { scene: JourneyScene }) {
  return <div className="r2c-scene-copy">
    <p>{scene.eyebrow}</p>
    <h1 id="r2c-scene-title">{scene.title}</h1>
    <span>{scene.description}</span>
  </div>;
}

import type { CSSProperties } from "react";
import { CINEMATIC_ASSETS, type CinematicAsset } from "../assets/asset-manifest";
import type { JourneyScene } from "../types/journey";

function Plate({ asset, className }: { asset: CinematicAsset; className: string }) {
  return <picture className={className}>
    <source srcSet={asset.avif} type="image/avif"/>
    <img
      src={asset.webp}
      width={asset.width}
      height={asset.height}
      alt=""
      decoding="async"
      draggable={false}
      style={{ objectPosition: asset.focalPoint }}
    />
  </picture>;
}

export function SceneFrame({ scene }: { scene: JourneyScene }) {
  const asset = CINEMATIC_ASSETS[scene.asset];

  return <section
    className={`r2c-scene r2c-scene-${scene.kind}`}
    data-motion={scene.motion}
    data-asset={scene.asset}
    aria-label={`${scene.title} cinematic environment`}
  >
    <Plate asset={asset} className="r2c-environment"/>
    {asset.windowMasks?.length ? <div className="r2c-window-motion" aria-hidden="true">
      {asset.windowMasks.map((mask, index) => <span
        key={`${scene.asset}-window-${index}`}
        className="r2c-window-mask"
        style={{
          clipPath: `inset(${mask.top}% ${mask.right}% ${mask.bottom}% ${mask.left}% round 5px)`,
          "--r2c-window-delay": `${index * 90}ms`,
        } as CSSProperties}
      >
        <span className="r2c-window-streaks"/>
      </span>)}
    </div> : null}
    <div className="r2c-glass-pass" aria-hidden="true"/>
    <div className="r2c-vignette" aria-hidden="true"/>
  </section>;
}

"use client";

import { memo, type CSSProperties } from "react";
import { Art, backgroundSet, svgUrl } from "./art";

/**
 * Parallax backdrop. Each borrower is one platform segment, one stage-width apart.
 * Travel = changing --station; layers translate at 0.3× (far), 0.6× (near) and 1× (platform).
 */
export const Scene = memo(function Scene({ stations, index }: { stations: string[]; index: number }) {
  const count = Math.max(1, stations.length);
  const nearCopies = Math.ceil(1 + 0.6 * (count - 1));
  const style = { "--station": index, "--stations": count } as CSSProperties;
  return <div className="r2-scene" style={style} aria-hidden="true">
    <div className="r2-layer r2-layer-far"><Art name="scene/cavern-far" priority/></div>
    <div className="r2-layer r2-layer-near">
      {Array.from({ length: nearCopies }, (_, i) => <Art key={i} name="scene/cavern-near"/>)}
    </div>
    <div className="r2-layer r2-layer-platform">
      {stations.map((name, i) => <div className="r2-segment" key={i}>
        <Art name="scene/platform" className="r2-platform" priority={i === 0}/>
        <div className="r2-sign" style={{ backgroundImage: `url("${svgUrl("ui/station-sign")}")` }}><span>{name}</span></div>
      </div>)}
      <div className="r2-rail" style={{ backgroundImage: backgroundSet("scene/rail-tile") }}/>
    </div>
  </div>;
});

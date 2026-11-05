import { memo, type CSSProperties } from "react";
import { R2_ASSETS, R2_PLAQUE_SPRITE, type R2PlaqueName, type R2RasterAsset } from "../assets.generated";

type RasterName = { [K in keyof typeof R2_ASSETS]: (typeof R2_ASSETS)[K] extends { kind: "raster" } ? K : never }[keyof typeof R2_ASSETS];
type SvgName = { [K in keyof typeof R2_ASSETS]: (typeof R2_ASSETS)[K] extends { kind: "svg" } ? K : never }[keyof typeof R2_ASSETS];

const srcSet = (one: string, two?: string) => (two ? `${one} 1x, ${two} 2x` : one);

/**
 * <picture> with AVIF then WebP, explicit intrinsic size (no layout shift) and a blurred
 * placeholder painted behind the image until it decodes.
 */
export const Art = memo(function Art({ name, className, priority = false, style }: {
  name: RasterName; className?: string; priority?: boolean; style?: CSSProperties;
}) {
  const asset = R2_ASSETS[name] as R2RasterAsset;
  const placeholder = asset.placeholder ? { backgroundImage: `url("${asset.placeholder}")`, backgroundSize: "100% 100%" } : undefined;
  return <picture className={className} style={style}>
    <source type="image/avif" srcSet={srcSet(asset.avif, asset["avif@2x"])}/>
    <source type="image/webp" srcSet={srcSet(asset.webp, asset["webp@2x"])}/>
    <img
      src={asset.webp} alt="" width={asset.w} height={asset.h} decoding="async" draggable={false}
      loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} style={placeholder}
    />
  </picture>;
});

export function svgUrl(name: SvgName) {
  const asset = R2_ASSETS[name];
  return asset.kind === "svg" ? asset.src : "";
}

export const SvgArt = memo(function SvgArt({ name, className }: { name: SvgName; className?: string }) {
  const asset = R2_ASSETS[name];
  if (asset.kind !== "svg") return null;
  // eslint-disable-next-line @next/next/no-img-element -- static, SVGO-optimised art
  return <img className={className} src={asset.src} alt="" width={asset.w} height={asset.h} decoding="async" loading="lazy" draggable={false}/>;
});

/** CSS `image-set()` for backgrounds (rail tile). */
export function backgroundSet(name: RasterName) {
  const a = R2_ASSETS[name] as R2RasterAsset;
  const set = (fmt: "avif" | "webp") => `url("${a[fmt]}") type("image/${fmt}") 1x${a[`${fmt}@2x`] ? `, url("${a[`${fmt}@2x`]}") type("image/${fmt}") 2x` : ""}`;
  return `image-set(${set("avif")}, ${set("webp")})`;
}

/** One emblem cut from the plaque sprite strip. */
export const Plaque = memo(function Plaque({ name, className }: { name: R2PlaqueName; className?: string }) {
  const s = R2_PLAQUE_SPRITE;
  const index = s.index[name];
  const style = {
    backgroundImage: `image-set(url("${s.avif}") type("image/avif") 1x, url("${s["avif@2x"]}") type("image/avif") 2x, url("${s.webp}") type("image/webp") 1x, url("${s["webp@2x"]}") type("image/webp") 2x)`,
    backgroundSize: `${s.count * 100}% 100%`,
    backgroundPosition: `${(index / (s.count - 1)) * 100}% 0`,
  } satisfies CSSProperties;
  return <span className={className ? `r2-plaque ${className}` : "r2-plaque"} style={style} aria-hidden="true"/>;
});

/** 8-frame flame strip stepped with transform only. */
export const LanternFlame = memo(function LanternFlame({ className }: { className?: string }) {
  return <span className={className ? `r2-flame ${className}` : "r2-flame"} aria-hidden="true">
    {/* eslint-disable-next-line @next/next/no-img-element -- static SVG sprite strip */}
    <img src={svgUrl("fx/lantern-flicker")} alt="" width={384} height={64} decoding="async" draggable={false}/>
  </span>;
});

export const TOOL_PLAQUES: Record<string, R2PlaqueName> = {
  veritaserum: "01-veritaserum", pensieve: "02-pensieve", griphook: "03-griphook", "marauders-map": "04-marauder",
  "goblins-balance": "05-balance", "time-turner": "06-timeturner", wizengamot: "07-hearing", "ministry-audit": "08-audit",
  "snape-clues": "09-sealed",
};

export function vaultLevel(remainingShare: number): "gold/vault-100" | "gold/vault-75" | "gold/vault-50" | "gold/vault-25" | "gold/vault-0" {
  const step = Math.round(remainingShare * 4) * 25;
  return `gold/vault-${step}` as "gold/vault-100";
}

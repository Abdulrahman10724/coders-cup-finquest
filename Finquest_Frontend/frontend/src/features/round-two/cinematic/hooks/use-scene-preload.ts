"use client";

import { useEffect } from "react";
import { CINEMATIC_ASSETS } from "../assets/asset-manifest";
import { JOURNEY_SCENES } from "../config/scenes";

export function useScenePreload(index: number) {
  useEffect(() => {
    const next = JOURNEY_SCENES[index + 1];
    if (!next) return;
    const asset = CINEMATIC_ASSETS[next.asset];
    const href = asset.avif ?? asset.webp;
    if (document.head.querySelector(`link[data-r2-preload="${href}"]`)) return;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = href;
    link.dataset.r2Preload = href;
    document.head.appendChild(link);
    return () => link.remove();
  }, [index]);
}

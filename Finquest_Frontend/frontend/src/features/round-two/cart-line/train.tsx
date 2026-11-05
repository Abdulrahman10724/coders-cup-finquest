"use client";

import { memo } from "react";
import type { TreasuryToolSummary } from "@/types/api";
import { Art, LanternFlame, Plaque, SvgArt, TOOL_PLAQUES } from "./art";
import { R2_PLAQUE_SPRITE, type R2PlaqueName } from "../assets.generated";

export const TOOL_PANEL_ID = "r2-tool-panel";
const plaqueNames = Object.keys(R2_PLAQUE_SPRITE.index) as R2PlaqueName[];

export const cartId = (key: string) => `r2-cart-${key}`;

/** One cart per available or locked tool, in registry order. Unreleased tools are not rendered. */
export const Train = memo(function Train({ tools, openKey, sealed, travelling, onOpen }: {
  tools: TreasuryToolSummary[]; openKey: string; sealed: boolean; travelling: boolean; onOpen: (tool: TreasuryToolSummary) => void;
}) {
  const visible = tools.filter((tool) => tool.status === "available" || tool.status === "locked");
  return <div className={travelling ? "r2-train is-travelling" : "r2-train"} role="group" aria-label="Investigation carts">
    {visible.map((tool, i) => {
      const number = String(tools.indexOf(tool) + 1).padStart(2, "0");
      const locked = tool.status === "locked";
      const open = tool.key === openKey;
      const plaque = TOOL_PLAQUES[tool.key] ?? plaqueNames[tools.indexOf(tool) % plaqueNames.length];
      const state = locked ? "locked" : sealed ? "sealed, read-only" : "available";
      return <div className="r2-cart-slot" key={tool.id}>
        {i > 0 ? <SvgArt name="cart/coupling" className="r2-coupling"/> : null}
        <button
          id={cartId(tool.key)} type="button"
          className={`r2-cart${open ? " is-open" : ""}${locked ? " is-locked" : ""}${sealed ? " is-sealed" : ""}`}
          aria-expanded={open} aria-controls={TOOL_PANEL_ID}
          aria-label={`${number} ${tool.title}, ${state}`}
          onClick={() => onOpen(tool)}
        >
          <Art name="cart/base" className="r2-cart-body"/>
          <Plaque name={plaque} className="r2-cart-plaque"/>
          <span className="r2-cart-number" aria-hidden="true">{number}</span>
          {open && !locked ? <><SvgArt name="cart/overlay-active" className="r2-cart-overlay"/><SvgArt name="cart/overlay-lantern" className="r2-cart-overlay r2-cart-lantern"/><LanternFlame className="r2-cart-flame"/></> : null}
          {locked || sealed ? <SvgArt name="cart/overlay-chains" className="r2-cart-overlay"/> : null}
          <span className="r2-cart-title" aria-hidden="true">{tool.title}</span>
        </button>
      </div>;
    })}
  </div>;
});

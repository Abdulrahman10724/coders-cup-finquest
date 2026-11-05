"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import type { TreasuryToolSummary } from "@/types/api";
import { Plaque, TOOL_PLAQUES } from "./art";
import { TOOL_PANEL_ID, cartId } from "./train";

/** Slides up from the train (~280 ms, transform + opacity). Renders at once; tools show their own skeletons. */
export function ToolPanel({ tool, number, borrowerName, onClose, children }: {
  tool: TreasuryToolSummary; number: string; borrowerName: string; onClose: () => void; children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [tool.key]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented) close(); };
    function close() { onClose(); document.getElementById(cartId(tool.key))?.focus({ preventScroll: true }); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, tool.key]);

  const plaque = TOOL_PLAQUES[tool.key];
  return <section id={TOOL_PANEL_ID} className="r2-panel" aria-labelledby="r2-panel-title">
    <header className="r2-panel-head">
      {plaque ? <Plaque name={plaque} className="r2-panel-plaque"/> : null}
      <div>
        <span className="eyebrow">Cart {number} · {borrowerName}</span>
        <h2 id="r2-panel-title" ref={heading} tabIndex={-1}>{tool.title}</h2>
      </div>
      <button type="button" className="icon-button r2-panel-close" aria-label={`Close ${tool.title}`}
        onClick={() => { onClose(); document.getElementById(cartId(tool.key))?.focus({ preventScroll: true }); }}>
        <X aria-hidden="true"/>
      </button>
    </header>
    <div className="r2-panel-body">{children}</div>
  </section>;
}

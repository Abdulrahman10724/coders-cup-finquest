"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { BeforeMount, OnMount } from "@monaco-editor/react";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <div className="python-editor-loading">Opening the Python workbench…</div>,
});

let monacoPrefetched = false;
export function prefetchPythonEditor(): void {
  if (monacoPrefetched || typeof window === "undefined") return;
  monacoPrefetched = true;
  const load = () => {
    void import("@monaco-editor/react").catch(() => undefined);
  };
  if ("requestIdleCallback" in window) {
    (window as Window & { requestIdleCallback: (cb: () => void) => number }).requestIdleCallback(load);
  } else {
    setTimeout(load, 150);
  }
}

const configure: BeforeMount = (monaco) => {
  monaco.editor.defineTheme("finquest-vault", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "7B8794", fontStyle: "italic" },
      { token: "keyword", foreground: "EBCF86" },
      { token: "string", foreground: "C8B889" },
      { token: "number", foreground: "D9A65A" },
    ],
    colors: {
      "editor.background": "#0d1117",
      "editor.foreground": "#eadfc4",
      "editorLineNumber.foreground": "#596574",
      "editorLineNumber.activeForeground": "#c9a24a",
      "editorCursor.foreground": "#ebcf86",
      "editor.selectionBackground": "#c9a24a33",
      "editor.inactiveSelectionBackground": "#c9a24a1f",
      "editorIndentGuide.background1": "#c9a24a14",
      "editorIndentGuide.activeBackground1": "#c9a24a40",
    },
  });
};

export function PythonCodeEditor({
  value,
  onChange,
  onMount,
  onRunShortcut,
}: {
  value: string;
  onChange: (value: string) => void;
  onMount?: OnMount;
  onRunShortcut?: () => void;
}) {
  const [monacoLoaded, setMonacoLoaded] = useState(false);
  const [fallbackMode, setFallbackMode] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const runRef = useRef(onRunShortcut);
  useEffect(() => {
    runRef.current = onRunShortcut;
  }, [onRunShortcut]);

  // If Monaco CDN does not respond within 2.5 seconds, smoothly activate resilient fallback editor
  useEffect(() => {
    if (monacoLoaded) return;
    const timer = setTimeout(() => {
      if (!monacoLoaded) {
        setFallbackMode(true);
      }
    }, 2500);
    return () => clearTimeout(timer);
  }, [monacoLoaded]);

  const handleEditorMount: OnMount = (editor, monaco) => {
    setMonacoLoaded(true);
    setFallbackMode(false);
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      runRef.current?.();
    });
    if (onMount) onMount(editor, monaco);
  };

  // Keyboard tab indentation handling for fallback editor
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      runRef.current?.();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const nextValue = value.substring(0, start) + "    " + value.substring(end);
      onChange(nextValue);
      setTimeout(() => {
        target.selectionStart = target.selectionEnd = start + 4;
      }, 0);
    }
  };

  if (fallbackMode) {
    return (
      <div style={{ position: "relative", width: "100%", height: "100%" }}>
        <div
          style={{
            position: "absolute",
            top: "6px",
            right: "12px",
            fontSize: "0.68rem",
            color: "#b49857",
            fontFamily: "var(--r1-font-mono)",
            zIndex: 10,
            background: "rgba(10,14,20,0.85)",
            padding: "2px 8px",
            borderRadius: "4px",
            border: "1px solid #333",
          }}
        >
          High-Performance Resilient Editor Active
        </div>
        <textarea
          ref={textareaRef}
          className="r1-wb-code-textarea"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
        />
      </div>
    );
  }

  return (
    <MonacoEditor
      height="100%"
      language="python"
      theme="finquest-vault"
      value={value}
      beforeMount={configure}
      onMount={handleEditorMount}
      onChange={(next) => onChange(next ?? "")}
      options={{
        automaticLayout: true,
        bracketPairColorization: { enabled: true },
        cursorBlinking: "smooth",
        fontFamily: '"JetBrains Mono", Menlo, Monaco, Consolas, monospace',
        fontLigatures: true,
        fontSize: 15,
        lineHeight: 24,
        minimap: { enabled: false },
        padding: { top: 14, bottom: 14 },
        quickSuggestions: true,
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        tabSize: 4,
        insertSpaces: true,
        wordWrap: "off",
        ariaLabel: "Python analysis draft",
      }}
    />
  );
}

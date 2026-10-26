"use client";

import dynamic from "next/dynamic";
import type { BeforeMount, OnMount } from "@monaco-editor/react";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <div className="python-editor-loading">Opening the Python workbench…</div>,
});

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

export function PythonCodeEditor({ value, onChange, onMount }: {
  value: string;
  onChange: (value: string) => void;
  onMount?: OnMount;
}) {
  return <MonacoEditor
    height="100%"
    language="python"
    theme="finquest-vault"
    value={value}
    beforeMount={configure}
    onMount={onMount}
    onChange={(next) => onChange(next ?? "")}
    options={{
      automaticLayout: true,
      bracketPairColorization: { enabled: true },
      cursorBlinking: "smooth",
      fontFamily: '"JetBrains Mono", Menlo, Monaco, Consolas, monospace',
      fontLigatures: true,
      fontSize: 16,
      lineHeight: 25,
      minimap: { enabled: false },
      padding: { top: 16, bottom: 16 },
      quickSuggestions: true,
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      tabSize: 4,
      insertSpaces: true,
      wordWrap: "off",
      ariaLabel: "Python analysis draft",
    }}
  />;
}

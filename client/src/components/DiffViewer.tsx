// client/src/components/DiffViewer.tsx — Side-by-side diff view using Monaco diff editor
import { DiffEditor } from "@monaco-editor/react";

interface DiffViewerProps {
  original: string;
  modified: string;
  filePath: string;
}

export function DiffViewer({ original, modified, filePath }: DiffViewerProps) {
  // Try to pretty-print JSON for better diff readability
  let origFormatted = original;
  let modFormatted = modified;
  try {
    origFormatted = JSON.stringify(JSON.parse(original), null, 2);
  } catch {}
  try {
    modFormatted = JSON.stringify(JSON.parse(modified), null, 2);
  } catch {}

  const language = filePath.endsWith(".json") || filePath.endsWith(".pbir") ? "json" : "plaintext";

  return (
    <div className="h-[60vh]">
      <DiffEditor
        height="100%"
        language={language}
        original={origFormatted}
        modified={modFormatted}
        theme="vs-dark"
        options={{
          fontSize: 13,
          fontFamily: "'JetBrains Mono', monospace",
          minimap: { enabled: false },
          readOnly: true,
          scrollBeyondLastLine: false,
          renderSideBySide: true,
          automaticLayout: true,
          padding: { top: 8 },
        }}
      />
    </div>
  );
}

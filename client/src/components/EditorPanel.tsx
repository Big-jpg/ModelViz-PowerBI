// client/src/components/EditorPanel.tsx — Monaco editor for viewing/editing files
import { useAppState } from "@/lib/store";
import { trpc } from "@/lib/trpc";
import Editor from "@monaco-editor/react";
import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Save, RotateCcw, FileJson, Code2 } from "lucide-react";
import { toast } from "sonner";

export function EditorPanel() {
  const { state, dispatch } = useAppState();
  const [editorContent, setEditorContent] = useState<string>("");
  const [originalContent, setOriginalContent] = useState<string>("");
  const [isModified, setIsModified] = useState(false);
  const editorRef = useRef<any>(null);

  const project = state.project || import.meta.env.VITE_ADO_PROJECT || "";

  // Fetch file content when a file is selected
  const {
    data: fileData,
    isLoading,
    error,
  } = trpc.ado.fileContent.useQuery(
    {
      project,
      repoId: state.repoId,
      branch: state.branch,
      path: state.selectedFilePath!,
    },
    { enabled: !!state.selectedFilePath && !!state.repoId && !!state.branch }
  );

  // Update editor when file data loads
  useEffect(() => {
    if (fileData?.content !== undefined) {
      // Check if there's a staged version
      const staged = state.stagedChanges.get(state.selectedFilePath!);
      if (staged) {
        setEditorContent(staged.newContent);
        setOriginalContent(fileData.content);
        setIsModified(true);
      } else {
        // Try to pretty-print JSON
        let content = fileData.content;
        try {
          const parsed = JSON.parse(content);
          content = JSON.stringify(parsed, null, 2);
        } catch {
          // Not JSON, use as-is
        }
        setEditorContent(content);
        setOriginalContent(content);
        setIsModified(false);
      }
    }
  }, [fileData?.content, state.selectedFilePath]);

  const handleEditorChange = useCallback(
    (value: string | undefined) => {
      if (value !== undefined) {
        setEditorContent(value);
        setIsModified(value !== originalContent);
      }
    },
    [originalContent]
  );

  const handleStage = useCallback(() => {
    if (!state.selectedFilePath) return;
    dispatch({
      type: "STAGE_CHANGE",
      change: {
        path: state.selectedFilePath,
        originalContent,
        newContent: editorContent,
        changeType: "edit",
      },
    });
    toast.success(`Staged: ${state.selectedFilePath.split("/").pop()}`);
  }, [state.selectedFilePath, originalContent, editorContent, dispatch]);

  const handleRevert = useCallback(() => {
    setEditorContent(originalContent);
    setIsModified(false);
    // Also unstage if staged
    if (state.selectedFilePath && state.stagedChanges.has(state.selectedFilePath)) {
      dispatch({ type: "UNSTAGE_CHANGE", path: state.selectedFilePath });
    }
    toast.info("Reverted to original");
  }, [originalContent, state.selectedFilePath, state.stagedChanges, dispatch]);

  const handleEditorMount = (editor: any) => {
    editorRef.current = editor;
  };

  // Determine language from file extension
  const getLanguage = (path: string | null): string => {
    if (!path) return "plaintext";
    if (path.endsWith(".json")) return "json";
    if (path.endsWith(".pbir")) return "json";
    if (path.endsWith(".ts") || path.endsWith(".tsx")) return "typescript";
    if (path.endsWith(".js") || path.endsWith(".jsx")) return "javascript";
    if (path.endsWith(".css")) return "css";
    if (path.endsWith(".html")) return "html";
    if (path.endsWith(".md")) return "markdown";
    return "plaintext";
  };

  if (!state.selectedFilePath) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-muted-foreground gap-3">
        <Code2 className="h-12 w-12 opacity-30" />
        <p className="text-sm">Select a file from the tree to view and edit</p>
        <p className="text-xs opacity-60">
          Click on any file, or use the Upload button to import modified JSON files
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="animate-pulse text-sm text-muted-foreground">Loading file...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center">
        <p className="text-sm text-destructive">Error: {error.message}</p>
      </div>
    );
  }

  const fileName = state.selectedFilePath.split("/").pop() || "";
  const isStaged = state.stagedChanges.has(state.selectedFilePath);

  return (
    <div className="h-full flex flex-col">
      {/* Editor toolbar */}
      <div className="h-9 border-b border-border flex items-center px-3 gap-2 shrink-0">
        <FileJson className="h-4 w-4 text-yellow-500" />
        <span className="text-xs font-mono text-foreground truncate flex-1">
          {state.selectedFilePath}
        </span>

        {isModified && (
          <Badge
            variant="outline"
            className="text-[10px] px-1.5 py-0 h-4 border-amber-500 text-amber-500"
          >
            modified
          </Badge>
        )}
        {isStaged && (
          <Badge
            variant="outline"
            className="text-[10px] px-1.5 py-0 h-4 border-green-500 text-green-500"
          >
            staged
          </Badge>
        )}

        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={handleRevert}
          disabled={!isModified && !isStaged}
        >
          <RotateCcw className="h-3.5 w-3.5 mr-1" />
          Revert
        </Button>
        <Button
          variant="default"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={handleStage}
          disabled={!isModified}
        >
          <Save className="h-3.5 w-3.5 mr-1" />
          Stage
        </Button>
      </div>

      {/* Monaco Editor */}
      <div className="flex-1">
        <Editor
          height="100%"
          language={getLanguage(state.selectedFilePath)}
          value={editorContent}
          onChange={handleEditorChange}
          onMount={handleEditorMount}
          theme="vs-dark"
          options={{
            fontSize: 13,
            fontFamily: "'JetBrains Mono', monospace",
            minimap: { enabled: false },
            lineNumbers: "on",
            scrollBeyondLastLine: false,
            wordWrap: "on",
            tabSize: 2,
            formatOnPaste: true,
            automaticLayout: true,
            padding: { top: 8 },
            renderLineHighlight: "line",
            cursorBlinking: "smooth",
            smoothScrolling: true,
          }}
        />
      </div>
    </div>
  );
}

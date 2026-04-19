// client/src/components/StagingPanel.tsx — Bottom panel for staging, diff, and commit
import { useAppState, type StagedChange } from "@/lib/store";
import { trpc } from "@/lib/trpc";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  GitCommit,
  Trash2,
  Eye,
  Send,
  FileJson,
  Plus,
  Minus,
  AlertCircle,
} from "lucide-react";
import { useState, useCallback, useMemo } from "react";
import { toast } from "sonner";
import { DiffViewer } from "./DiffViewer";

export function StagingPanel() {
  const { state, dispatch } = useAppState();
  const [commitMessage, setCommitMessage] = useState("");
  const [showDiff, setShowDiff] = useState(false);
  const [diffChange, setDiffChange] = useState<StagedChange | null>(null);
  const [showCommitConfirm, setShowCommitConfirm] = useState(false);

  const project = state.project || import.meta.env.VITE_ADO_PROJECT || "";
  const utils = trpc.useUtils();

  const pushMutation = trpc.ado.push.useMutation({
    onSuccess: (data) => {
      toast.success(`Committed successfully! Push ID: ${data.pushId}`);
      dispatch({ type: "CLEAR_STAGED" });
      setCommitMessage("");
      setShowCommitConfirm(false);
      // Invalidate tree to refresh
      utils.ado.tree.invalidate();
    },
    onError: (err) => {
      toast.error(`Commit failed: ${err.message}`);
    },
  });

  const stagedList = useMemo(
    () => Array.from(state.stagedChanges.entries()),
    [state.stagedChanges]
  );

  const handleViewDiff = useCallback((change: StagedChange) => {
    setDiffChange(change);
    setShowDiff(true);
  }, []);

  const handleUnstage = useCallback(
    (path: string) => {
      dispatch({ type: "UNSTAGE_CHANGE", path });
      toast.info(`Unstaged: ${path.split("/").pop()}`);
    },
    [dispatch]
  );

  const handleCommit = useCallback(() => {
    if (!commitMessage.trim()) {
      toast.error("Please enter a commit message");
      return;
    }
    if (stagedList.length === 0) {
      toast.error("No changes staged");
      return;
    }
    setShowCommitConfirm(true);
  }, [commitMessage, stagedList]);

  const confirmCommit = useCallback(() => {
    pushMutation.mutate({
      project,
      repoId: state.repoId,
      branch: state.branch,
      commitMessage: commitMessage.trim(),
      changes: stagedList.map(([_, change]) => ({
        path: change.path,
        content: change.newContent,
        changeType: change.changeType,
      })),
    });
  }, [pushMutation, project, state.repoId, state.branch, commitMessage, stagedList]);

  // Calculate diff stats
  const totalAdditions = useMemo(() => {
    let adds = 0;
    let dels = 0;
    for (const [_, change] of stagedList) {
      const origLines = change.originalContent.split("\n").length;
      const newLines = change.newContent.split("\n").length;
      adds += Math.max(0, newLines - origLines);
      dels += Math.max(0, origLines - newLines);
    }
    return { adds, dels };
  }, [stagedList]);

  return (
    <div className="h-full flex flex-col bg-card">
      {/* Panel header */}
      <div className="h-9 border-b border-border flex items-center px-3 gap-2 shrink-0">
        <GitCommit className="h-4 w-4 text-primary" />
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Staged Changes
        </span>
        {stagedList.length > 0 && (
          <>
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">
              {stagedList.length} file{stagedList.length !== 1 ? "s" : ""}
            </Badge>
            <span className="text-[10px] text-green-500">+{totalAdditions.adds}</span>
            <span className="text-[10px] text-red-500">-{totalAdditions.dels}</span>
          </>
        )}
      </div>

      {stagedList.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-muted-foreground">
          <p className="text-xs">
            No staged changes. Edit files and click "Stage" to queue changes for commit.
          </p>
        </div>
      ) : (
        <>
          {/* Staged files list */}
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-1">
              {stagedList.map(([path, change]) => (
                <div
                  key={path}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-sm hover:bg-accent/50 group"
                >
                  <FileJson className="h-4 w-4 text-yellow-500 shrink-0" />
                  <span className="text-xs font-mono truncate flex-1">{path}</span>
                  <Badge
                    variant="outline"
                    className="text-[10px] px-1 py-0 h-4 border-amber-500/50 text-amber-500 shrink-0"
                  >
                    {change.changeType}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => handleViewDiff(change)}
                    title="View diff"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity text-destructive"
                    onClick={() => handleUnstage(path)}
                    title="Unstage"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </ScrollArea>

          {/* Commit bar */}
          <div className="border-t border-border p-3 flex items-center gap-2 shrink-0">
            <Input
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              placeholder="Commit message..."
              className="h-8 text-xs font-mono flex-1 bg-secondary"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleCommit();
                }
              }}
            />
            <Button
              variant="default"
              size="sm"
              className="h-8 px-3 text-xs"
              onClick={handleCommit}
              disabled={pushMutation.isPending || !commitMessage.trim()}
            >
              {pushMutation.isPending ? (
                <span className="animate-pulse">Pushing...</span>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5 mr-1" />
                  Commit & Push
                </>
              )}
            </Button>
          </div>
        </>
      )}

      {/* Diff dialog */}
      <Dialog open={showDiff} onOpenChange={setShowDiff}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-sm font-mono">
              Diff: {diffChange?.path.split("/").pop()}
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-auto">
            {diffChange && (
              <DiffViewer
                original={diffChange.originalContent}
                modified={diffChange.newContent}
                filePath={diffChange.path}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Commit confirmation dialog */}
      <Dialog open={showCommitConfirm} onOpenChange={setShowCommitConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-amber-500" />
              Confirm Push
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm">
              You are about to push <strong>{stagedList.length}</strong> file change
              {stagedList.length !== 1 ? "s" : ""} to:
            </p>
            <div className="bg-secondary rounded-md p-3 space-y-1">
              <p className="text-xs font-mono">
                <span className="text-muted-foreground">repo:</span> {state.repoName}
              </p>
              <p className="text-xs font-mono">
                <span className="text-muted-foreground">branch:</span> {state.branch}
              </p>
              <p className="text-xs font-mono">
                <span className="text-muted-foreground">message:</span> {commitMessage}
              </p>
            </div>
            <div className="space-y-1">
              {stagedList.map(([path]) => (
                <p key={path} className="text-xs font-mono text-muted-foreground">
                  {path}
                </p>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCommitConfirm(false)}>
              Cancel
            </Button>
            <Button onClick={confirmCommit} disabled={pushMutation.isPending}>
              {pushMutation.isPending ? "Pushing..." : "Confirm Push"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

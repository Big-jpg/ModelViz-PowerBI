// client/src/components/Header.tsx — Top bar with repo/branch selectors
import { useAppState } from "@/lib/store";
import { trpc } from "@/lib/trpc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { GitBranch, Database, FolderGit2 } from "lucide-react";
import { useMemo } from "react";

export function Header() {
  const { state, dispatch } = useAppState();

  // Default project — set VITE_ADO_PROJECT in your .env to override
  const defaultProject = import.meta.env.VITE_ADO_PROJECT ?? "";
  const project = state.project || defaultProject;

  // Fetch repos
  const { data: repos, isLoading: reposLoading } = trpc.ado.repos.useQuery(
    { project },
    { enabled: !!project }
  );

  // Fetch branches when repo is selected
  const { data: branches, isLoading: branchesLoading } = trpc.ado.branches.useQuery(
    { project, repoId: state.repoId },
    { enabled: !!state.repoId && !!project }
  );

  const stagedCount = state.stagedChanges.size;

  return (
    <header className="h-12 border-b border-border bg-card flex items-center px-4 gap-4 shrink-0">
      {/* Logo */}
      <div className="flex items-center gap-2 mr-2">
        <Database className="h-5 w-5 text-primary" />
        <span className="font-semibold text-sm tracking-tight">ModelViz</span>
      </div>

      {/* Repo selector */}
      <div className="flex items-center gap-2">
        <FolderGit2 className="h-4 w-4 text-muted-foreground" />
        <Select
          value={state.repoId || ""}
          onValueChange={(val) => {
            const repo = repos?.find((r) => r.id === val);
            if (repo) {
              dispatch({ type: "SET_REPO", repoId: repo.id, repoName: repo.name });
              // Auto-select default branch
              dispatch({ type: "SET_BRANCH", branch: repo.defaultBranch });
            }
          }}
        >
          <SelectTrigger className="w-[220px] h-8 text-xs font-mono bg-secondary border-border">
            <SelectValue placeholder={reposLoading ? "Loading repos..." : "Select repository"} />
          </SelectTrigger>
          <SelectContent>
            {repos?.map((repo) => (
              <SelectItem key={repo.id} value={repo.id} className="text-xs font-mono">
                {repo.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Branch selector */}
      <div className="flex items-center gap-2">
        <GitBranch className="h-4 w-4 text-muted-foreground" />
        <Select
          value={state.branch || ""}
          onValueChange={(val) => dispatch({ type: "SET_BRANCH", branch: val })}
          disabled={!state.repoId}
        >
          <SelectTrigger className="w-[180px] h-8 text-xs font-mono bg-secondary border-border">
            <SelectValue placeholder={branchesLoading ? "Loading..." : "Select branch"} />
          </SelectTrigger>
          <SelectContent>
            {branches?.map((b) => (
              <SelectItem key={b.name} value={b.name} className="text-xs font-mono">
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Staged changes count */}
      {stagedCount > 0 && (
        <Badge variant="default" className="text-xs">
          {stagedCount} staged
        </Badge>
      )}
    </header>
  );
}

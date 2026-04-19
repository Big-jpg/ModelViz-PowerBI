// client/src/components/FileTree.tsx — Left panel file tree with PBIR-aware friendly names
import { useAppState } from "@/lib/store";
import { trpc } from "@/lib/trpc";
import { buildTree, type TreeNode } from "@/lib/pbir";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  ChevronRight,
  ChevronDown,
  File,
  Folder,
  FolderOpen,
  LayoutDashboard,
  Filter,
  BarChart2,
  PieChart,
  Table,
  Image,
  MousePointerClick,
  CreditCard,
  Type,
  Square,
  TrendingUp,
  Box,
  FileJson,
  Upload,
} from "lucide-react";
import { useState, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";

// Map visual types to icons
function getVisualIcon(visualType?: string) {
  if (!visualType) return <Box className="h-4 w-4 text-muted-foreground" />;
  const map: Record<string, React.ReactNode> = {
    tableEx: <Table className="h-4 w-4 text-blue-400" />,
    pivotTable: <Table className="h-4 w-4 text-blue-400" />,
    slicer: <Filter className="h-4 w-4 text-amber-400" />,
    pieChart: <PieChart className="h-4 w-4 text-green-400" />,
    clusteredColumnChart: <BarChart2 className="h-4 w-4 text-purple-400" />,
    lineClusteredColumnComboChart: <BarChart2 className="h-4 w-4 text-purple-400" />,
    lineChart: <TrendingUp className="h-4 w-4 text-cyan-400" />,
    cardVisual: <CreditCard className="h-4 w-4 text-orange-400" />,
    card: <CreditCard className="h-4 w-4 text-orange-400" />,
    image: <Image className="h-4 w-4 text-pink-400" />,
    actionButton: <MousePointerClick className="h-4 w-4 text-yellow-400" />,
    textbox: <Type className="h-4 w-4 text-gray-400" />,
    shape: <Square className="h-4 w-4 text-gray-400" />,
  };
  return map[visualType] || <Box className="h-4 w-4 text-muted-foreground" />;
}

/**
 * Extract the most meaningful label from a parsed visual.json.
 *
 * Priority order:
 *   1. vcObjects.title[0].properties.text.expr.Literal.Value  (user-set title)
 *   2. First queryState projection displayName across all query buckets
 *      (covers slicer Category, Y-axis, Values, etc.)
 *   3. Fall back to `${visualType} (${guid.substring(0,8)}...)`
 */
function extractVisualLabel(parsed: Record<string, unknown>, visualType: string, guid: string): string {
  const fallback = `${visualType} (${guid.substring(0, 8)}...)`;

  try {
    // 1. User-set title via vcObjects
    const vcObjects = (parsed as any)?.visual?.objects?.title;
    if (Array.isArray(vcObjects) && vcObjects.length > 0) {
      const titleProp = vcObjects[0]?.properties?.text?.expr?.Literal?.Value;
      if (typeof titleProp === "string" && titleProp.trim()) {
        // Power BI stores string literals with surrounding single quotes: 'My Title'
        const cleaned = titleProp.replace(/^'(.*)'$/, "$1").trim();
        if (cleaned) return `${visualType} — ${cleaned}`;
      }
    }

    // 2. First projection displayName from any queryState bucket
    const queryState = (parsed as any)?.visual?.query?.queryState;
    if (queryState && typeof queryState === "object") {
      // Preferred buckets in order of informativeness.
      // "Values" is used by slicers; "Y" by combo/column charts; "Rows"/"Columns" by pivot tables.
      const bucketPriority = ["Y", "Values", "Rows", "Columns", "Category", "X", "Series", "Details"];
      for (const bucket of bucketPriority) {
        const projections = queryState[bucket]?.projections;
        if (Array.isArray(projections) && projections.length > 0) {
          const first = projections[0];
          // displayName is the user-visible field name set by Power BI
          const displayName: string =
            first?.displayName ||
            first?.field?.Measure?.Property ||
            first?.field?.Column?.Property ||
            first?.field?.HierarchyLevel?.Level ||
            "";
          if (displayName.trim()) {
            return `${visualType} — ${displayName.trim()}`;
          }
        }
      }

      // Fallback: try any remaining bucket
      for (const bucket of Object.keys(queryState)) {
        if (bucketPriority.includes(bucket)) continue;
        const projections = queryState[bucket]?.projections;
        if (Array.isArray(projections) && projections.length > 0) {
          const first = projections[0];
          const displayName: string =
            first?.displayName ||
            first?.field?.Measure?.Property ||
            first?.field?.Column?.Property ||
            first?.field?.HierarchyLevel?.Level ||
            "";
          if (displayName.trim()) {
            return `${visualType} — ${displayName.trim()}`;
          }
        }
      }
    }
  } catch {
    // Parsing errors fall through to fallback
  }

  return fallback;
}

export function FileTree() {
  const { state, dispatch } = useAppState();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: treeItems, isLoading, error } = trpc.ado.tree.useQuery(
    {
      project: state.project || import.meta.env.VITE_ADO_PROJECT || "",
      repoId: state.repoId,
      branch: state.branch,
    },
    { enabled: !!state.repoId && !!state.branch }
  );

  // Build tree from flat items
  const tree = useMemo(() => {
    if (!treeItems) return null;
    const items = treeItems.map((t) => ({
      path: t.relativePath,
      isFolder: t.gitObjectType === "tree",
    }));
    return buildTree(items);
  }, [treeItems]);

  const trpcUtils = trpc.useUtils();

  // Handle file upload for mapping to GUID paths
  const handleFileUpload = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files;
      if (!files) return;

      const project = state.project || import.meta.env.VITE_ADO_PROJECT || "";

      Array.from(files).forEach((file) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
          const content = e.target?.result as string;
          try {
            const json = JSON.parse(content);
            const guid = json.name;
            if (!guid) {
              toast.error(`Could not find 'name' (GUID) field in ${file.name}`);
              return;
            }

            if (!treeItems) return;
            const matchingItem = treeItems.find(
              (t) =>
                t.relativePath.includes(`/${guid}/`) &&
                t.relativePath.endsWith(`/${file.name}`)
            );

            if (matchingItem) {
              let originalContent = "";
              try {
                const orig = await trpcUtils.ado.fileContent.fetch({
                  project,
                  repoId: state.repoId,
                  branch: state.branch,
                  path: matchingItem.relativePath,
                });
                originalContent = orig.content;
              } catch {
                // File might be new
              }

              dispatch({
                type: "STAGE_CHANGE",
                change: {
                  path: matchingItem.relativePath,
                  originalContent,
                  newContent: content,
                  changeType: "edit",
                },
              });
              toast.success(`Mapped ${file.name} to ${matchingItem.relativePath}`);
            } else {
              toast.error(
                `Could not find matching path for GUID ${guid} in the repo tree. File: ${file.name}`
              );
            }
          } catch {
            toast.error(`Failed to parse ${file.name} as JSON`);
          }
        };
        reader.readAsText(file);
      });

      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [treeItems, dispatch, state.project, state.repoId, state.branch, trpcUtils]
  );

  if (!state.repoId || !state.branch) {
    return (
      <div className="h-full flex items-center justify-center p-4">
        <p className="text-sm text-muted-foreground text-center">
          Select a repository and branch to browse files
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="p-3 space-y-2">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-6 w-full" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center p-4">
        <p className="text-sm text-destructive text-center">
          Error loading tree: {error.message}
        </p>
      </div>
    );
  }

  return (
    // overflow-hidden on the outer container ensures the ResizablePanel boundary
    // is respected. The ScrollArea below takes flex-1 and handles its own scroll.
    <div className="h-full flex flex-col overflow-hidden">
      {/* Tree header */}
      <div className="h-9 border-b border-border flex items-center justify-between px-3 shrink-0">
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Explorer
        </span>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
          title="Upload JSON files (auto-mapped to GUID paths)"
        >
          <Upload className="h-3.5 w-3.5" />
          Upload
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          multiple
          className="hidden"
          onChange={handleFileUpload}
        />
      </div>

      {/* Scrollable tree content — explicit overflow-y-auto ensures native scroll
          even if the Radix ScrollArea thumb doesn't render in all environments */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        <div className="p-1">
          {tree &&
            tree.children.map((node) => (
              <TreeNodeView
                key={node.path}
                node={node}
                depth={0}
                project={state.project || import.meta.env.VITE_ADO_PROJECT || ""}
                repoId={state.repoId}
                branch={state.branch}
              />
            ))}
        </div>
      </div>
    </div>
  );
}

// ── Individual tree node ──────────────────────────────────────────

function TreeNodeView({
  node,
  depth,
  project,
  repoId,
  branch,
}: {
  node: TreeNode;
  depth: number;
  project: string;
  repoId: string;
  branch: string;
}) {
  const { state, dispatch } = useAppState();
  const [expanded, setExpanded] = useState(depth < 2);

  // For page folders, fetch page.json to get displayName
  const isPageDir = node.nodeType === "page";
  const pageJsonPath = isPageDir ? `${node.path}/page.json` : null;
  const { data: pageData } = trpc.ado.fileContent.useQuery(
    { project, repoId, branch, path: pageJsonPath! },
    { enabled: !!pageJsonPath }
  );

  // For visual folders, fetch visual.json to get visualType + rich label
  const isVisualDir = node.nodeType === "visual";
  const visualJsonPath = isVisualDir ? `${node.path}/visual.json` : null;
  const { data: visualData } = trpc.ado.fileContent.useQuery(
    { project, repoId, branch, path: visualJsonPath! },
    { enabled: !!visualJsonPath }
  );

  // Parse friendly names
  let displayName = node.name;
  let visualType: string | undefined;
  let guid: string | undefined;

  if (pageData?.content) {
    try {
      const parsed = JSON.parse(pageData.content);
      displayName = parsed.displayName || node.name;
      guid = parsed.name;
    } catch {}
  }

  if (visualData?.content) {
    try {
      const parsed = JSON.parse(visualData.content);
      visualType = parsed.visual?.visualType;
      guid = parsed.name;

      if (visualType && guid) {
        displayName = extractVisualLabel(parsed, visualType, guid);
      } else {
        displayName = node.name;
      }
    } catch {}
  }

  const isSelected = state.selectedFilePath === node.path;
  const isStaged = state.stagedChanges.has(node.path);
  const isJson = node.path.endsWith(".json");

  const handleClick = () => {
    if (node.isFolder) {
      setExpanded(!expanded);
    } else {
      dispatch({ type: "SELECT_FILE", path: node.path });
    }
  };

  // Icon selection
  let icon: React.ReactNode;
  if (node.isFolder) {
    if (node.nodeType === "report") {
      icon = <LayoutDashboard className="h-4 w-4 text-primary" />;
    } else if (node.nodeType === "page") {
      icon = expanded ? (
        <FolderOpen className="h-4 w-4 text-blue-400" />
      ) : (
        <Folder className="h-4 w-4 text-blue-400" />
      );
    } else if (node.nodeType === "visual") {
      icon = getVisualIcon(visualType);
    } else {
      icon = expanded ? (
        <FolderOpen className="h-4 w-4 text-muted-foreground" />
      ) : (
        <Folder className="h-4 w-4 text-muted-foreground" />
      );
    }
  } else if (isJson) {
    icon = <FileJson className="h-4 w-4 text-yellow-500" />;
  } else {
    icon = <File className="h-4 w-4 text-muted-foreground" />;
  }

  return (
    <div>
      <button
        onClick={handleClick}
        className={`w-full flex items-center gap-1.5 py-1 px-2 text-xs rounded-sm transition-colors hover:bg-accent/50 ${
          isSelected ? "bg-accent text-accent-foreground" : ""
        }`}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
      >
        {/* Expand/collapse chevron */}
        {node.isFolder ? (
          expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )
        ) : (
          <span className="w-3.5 shrink-0" />
        )}

        {icon}

        <span className="truncate font-mono text-xs">{displayName}</span>

        {/* Status badges */}
        {isStaged && (
          <Badge
            variant="outline"
            className="ml-auto shrink-0 text-[10px] px-1 py-0 h-4 border-amber-500 text-amber-500"
          >
            M
          </Badge>
        )}
        {node.nodeType === "page" && !isStaged && (
          <Badge
            variant="outline"
            className="ml-auto shrink-0 text-[10px] px-1 py-0 h-4 border-blue-500/50 text-blue-400"
          >
            page
          </Badge>
        )}
        {visualType && !isStaged && (
          <Badge
            variant="outline"
            className="ml-auto shrink-0 text-[10px] px-1 py-0 h-4 border-purple-500/50 text-purple-400"
          >
            {visualType}
          </Badge>
        )}
      </button>

      {/* Children */}
      {node.isFolder && expanded && (
        <div>
          {node.children.map((child) => (
            <TreeNodeView
              key={child.path}
              node={child}
              depth={depth + 1}
              project={project}
              repoId={repoId}
              branch={branch}
            />
          ))}
        </div>
      )}
    </div>
  );
}

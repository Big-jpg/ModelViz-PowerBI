// client/src/lib/pbir.ts — PBIR folder structure parsing utilities

export interface TreeNode {
  /** Full path in repo */
  path: string;
  /** Display name (friendly) */
  name: string;
  /** Whether this is a folder */
  isFolder: boolean;
  /** Children nodes */
  children: TreeNode[];
  /** Node type for icon/badge rendering */
  nodeType: "root" | "report" | "page" | "visual" | "file" | "folder" | "definition" | "staticResources";
  /** Extra metadata */
  meta?: {
    displayName?: string;
    visualType?: string;
    guid?: string;
  };
}

/**
 * Given a flat list of file paths from Azure DevOps, build a hierarchical tree.
 * Also enriches PBIR-specific nodes with friendly names once JSON content is available.
 */
export function buildTree(paths: { path: string; isFolder: boolean }[]): TreeNode {
  const root: TreeNode = {
    path: "/",
    name: "/",
    isFolder: true,
    children: [],
    nodeType: "root",
  };

  for (const item of paths) {
    const parts = item.path.split("/").filter(Boolean);
    let current = root;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const fullPath = "/" + parts.slice(0, i + 1).join("/");
      const isLast = i === parts.length - 1;
      const isFolder = isLast ? item.isFolder : true;

      let child = current.children.find((c) => c.path === fullPath);
      if (!child) {
        child = {
          path: fullPath,
          name: part,
          isFolder,
          children: [],
          nodeType: classifyNode(fullPath, part, isFolder),
        };
        current.children.push(child);
      }
      current = child;
    }
  }

  // Sort: folders first, then alphabetically
  sortTree(root);
  return root;
}

function classifyNode(path: string, name: string, isFolder: boolean): TreeNode["nodeType"] {
  if (name.endsWith(".Report") && isFolder) return "report";
  if (path.match(/\/definition\/pages\/[^/]+$/) && isFolder) return "page";
  if (path.match(/\/visuals\/[^/]+$/) && isFolder) return "visual";
  if (name === "definition" && isFolder) return "definition";
  if (name === "StaticResources" && isFolder) return "staticResources";
  if (isFolder) return "folder";
  return "file";
}

function sortTree(node: TreeNode) {
  node.children.sort((a, b) => {
    if (a.isFolder && !b.isFolder) return -1;
    if (!a.isFolder && b.isFolder) return 1;
    return a.name.localeCompare(b.name);
  });
  for (const child of node.children) {
    sortTree(child);
  }
}

/**
 * Enrich tree nodes with friendly names from parsed JSON content.
 * Call this after fetching page.json and visual.json contents.
 */
export function enrichNodeFromJson(node: TreeNode, jsonContent: string): void {
  try {
    const data = JSON.parse(jsonContent);
    if (node.nodeType === "page" || node.path.endsWith("/page.json")) {
      // page.json has displayName
      const parent = node.nodeType === "page" ? node : undefined;
      if (data.displayName) {
        node.meta = { ...node.meta, displayName: data.displayName, guid: data.name };
        node.name = data.displayName;
      }
    }
    if (node.path.endsWith("/visual.json")) {
      const visualType = data.visual?.visualType || "unknown";
      node.meta = { ...node.meta, visualType, guid: data.name };
      node.name = `${visualType} (${data.name?.substring(0, 8)}...)`;
    }
  } catch {
    // Not valid JSON, leave as-is
  }
}

/** Check if a path is a PBIR page folder */
export function isPageFolder(path: string): boolean {
  return /\/definition\/pages\/[^/]+$/.test(path);
}

/** Check if a path is a PBIR visual folder */
export function isVisualFolder(path: string): boolean {
  return /\/visuals\/[^/]+$/.test(path);
}

/** Get a short GUID display (first 8 chars) */
export function shortGuid(guid: string): string {
  return guid.length > 8 ? guid.substring(0, 8) + "..." : guid;
}

/** Determine the visual type icon name based on visualType string */
export function getVisualTypeIcon(visualType: string): string {
  const map: Record<string, string> = {
    tableEx: "table",
    pivotTable: "table",
    slicer: "filter",
    pieChart: "pie-chart",
    clusteredColumnChart: "bar-chart-2",
    lineClusteredColumnComboChart: "bar-chart",
    lineChart: "trending-up",
    cardVisual: "credit-card",
    card: "credit-card",
    image: "image",
    actionButton: "mouse-pointer-click",
    textbox: "type",
    shape: "square",
  };
  return map[visualType] || "box";
}

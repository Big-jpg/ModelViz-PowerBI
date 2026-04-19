// server/modelviz.test.ts — Tests for PBIR tree building and ADO push
import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// ── PBIR tree building tests (client-side logic tested via import) ──

// We test the buildTree + classifyNode logic directly
// since the client code is pure functions
import { buildTree, type TreeNode } from "../client/src/lib/pbir";

describe("buildTree", () => {
  it("builds a hierarchical tree from flat paths", () => {
    const items = [
      { path: "/folder/file.json", isFolder: false },
      { path: "/folder", isFolder: true },
      { path: "/other.txt", isFolder: false },
    ];
    const tree = buildTree(items);
    expect(tree.children).toHaveLength(2);
    // folders first
    expect(tree.children[0].name).toBe("folder");
    expect(tree.children[0].isFolder).toBe(true);
    expect(tree.children[0].children).toHaveLength(1);
    expect(tree.children[0].children[0].name).toBe("file.json");
    expect(tree.children[1].name).toBe("other.txt");
    expect(tree.children[1].isFolder).toBe(false);
  });

  it("classifies .Report folders as report type", () => {
    const items = [
      { path: "/Reports/MyReport.Report", isFolder: true },
      { path: "/Reports/MyReport.Report/definition.pbir", isFolder: false },
    ];
    const tree = buildTree(items);
    const reports = tree.children[0]; // Reports folder
    const report = reports.children[0]; // MyReport.Report
    expect(report.nodeType).toBe("report");
  });

  it("classifies PBIR page folders correctly", () => {
    const items = [
      { path: "/Report.Report/definition/pages/abc-123", isFolder: true },
      { path: "/Report.Report/definition/pages/abc-123/page.json", isFolder: false },
    ];
    const tree = buildTree(items);
    // Navigate: Report.Report > definition > pages > abc-123
    const reportFolder = tree.children[0];
    const defFolder = reportFolder.children[0];
    const pagesFolder = defFolder.children[0];
    const pageFolder = pagesFolder.children[0];
    expect(pageFolder.nodeType).toBe("page");
    expect(pageFolder.name).toBe("abc-123");
  });

  it("classifies PBIR visual folders correctly", () => {
    const items = [
      { path: "/Report.Report/definition/pages/p1/visuals/v1", isFolder: true },
      { path: "/Report.Report/definition/pages/p1/visuals/v1/visual.json", isFolder: false },
    ];
    const tree = buildTree(items);
    const reportFolder = tree.children[0];
    const defFolder = reportFolder.children[0];
    const pagesFolder = defFolder.children[0];
    const pageFolder = pagesFolder.children[0];
    const visualsFolder = pageFolder.children[0];
    const visualFolder = visualsFolder.children[0];
    expect(visualFolder.nodeType).toBe("visual");
  });

  it("classifies definition folder correctly", () => {
    const items = [
      { path: "/Report.Report/definition", isFolder: true },
      { path: "/Report.Report/definition/pages", isFolder: true },
    ];
    const tree = buildTree(items);
    const reportFolder = tree.children[0];
    const defFolder = reportFolder.children[0];
    expect(defFolder.nodeType).toBe("definition");
  });

  it("sorts folders before files, then alphabetically", () => {
    const items = [
      { path: "/z-file.txt", isFolder: false },
      { path: "/a-folder", isFolder: true },
      { path: "/b-file.txt", isFolder: false },
      { path: "/c-folder", isFolder: true },
    ];
    const tree = buildTree(items);
    expect(tree.children[0].name).toBe("a-folder");
    expect(tree.children[1].name).toBe("c-folder");
    expect(tree.children[2].name).toBe("b-file.txt");
    expect(tree.children[3].name).toBe("z-file.txt");
  });
});

// ── enrichNodeFromJson tests ──

import { enrichNodeFromJson } from "../client/src/lib/pbir";

describe("enrichNodeFromJson", () => {
  it("enriches a page node with displayName from page.json", () => {
    const node: TreeNode = {
      path: "/Report.Report/definition/pages/abc-123",
      name: "abc-123",
      isFolder: true,
      children: [],
      nodeType: "page",
    };
    const json = JSON.stringify({ displayName: "Sales Overview", name: "abc-123-full-guid" });
    enrichNodeFromJson(node, json);
    expect(node.name).toBe("Sales Overview");
    expect(node.meta?.displayName).toBe("Sales Overview");
    expect(node.meta?.guid).toBe("abc-123-full-guid");
  });

  it("enriches a visual.json file node with visualType", () => {
    const node: TreeNode = {
      path: "/Report.Report/definition/pages/p1/visuals/v1/visual.json",
      name: "visual.json",
      isFolder: false,
      children: [],
      nodeType: "file",
    };
    const json = JSON.stringify({
      name: "v1-full-guid",
      visual: { visualType: "tableEx" },
    });
    enrichNodeFromJson(node, json);
    expect(node.meta?.visualType).toBe("tableEx");
    expect(node.meta?.guid).toBe("v1-full-guid");
  });

  it("handles invalid JSON gracefully", () => {
    const node: TreeNode = {
      path: "/Report.Report/definition/pages/abc-123",
      name: "abc-123",
      isFolder: true,
      children: [],
      nodeType: "page",
    };
    enrichNodeFromJson(node, "not valid json {{{");
    expect(node.name).toBe("abc-123"); // unchanged
  });
});

// ── Azure DevOps tRPC router tests ──

function createPublicContext(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as unknown as TrpcContext["res"],
  };
}

// Integration tests — require AZURE_DEVOPS_PAT, AZURE_DEVOPS_ORG, AZURE_DEVOPS_PROJECT env vars
const TEST_PROJECT = process.env.AZURE_DEVOPS_PROJECT ?? "";

describe("ado.repos", () => {
  it("returns a list of repos from Azure DevOps", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    const repos = await caller.ado.repos({ project: TEST_PROJECT });
    expect(Array.isArray(repos)).toBe(true);
    expect(repos.length).toBeGreaterThan(0);
    expect(repos[0]).toHaveProperty("id");
    expect(repos[0]).toHaveProperty("name");
    expect(repos[0]).toHaveProperty("defaultBranch");
  }, 15000);
});

describe("ado.branches", () => {
  it("returns branches for a repo", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    const repos = await caller.ado.repos({ project: TEST_PROJECT });
    const repo = repos[0];
    const branches = await caller.ado.branches({
      project: TEST_PROJECT,
      repoId: repo.id,
    });
    expect(Array.isArray(branches)).toBe(true);
    expect(branches.length).toBeGreaterThan(0);
    expect(branches[0]).toHaveProperty("name");
  }, 15000);
});

describe("ado.tree", () => {
  it("returns tree items for a repo/branch", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    const repos = await caller.ado.repos({ project: TEST_PROJECT });
    const repo = repos[0];
    const tree = await caller.ado.tree({
      project: TEST_PROJECT,
      repoId: repo.id,
      branch: repo.defaultBranch,
    });
    expect(Array.isArray(tree)).toBe(true);
    expect(tree.length).toBeGreaterThan(0);
    expect(tree[0]).toHaveProperty("relativePath");
    expect(tree[0]).toHaveProperty("gitObjectType");
  }, 15000);
});

describe("ado.fileContent", () => {
  it("returns file content for a known file", async () => {
    const ctx = createPublicContext();
    const caller = appRouter.createCaller(ctx);
    const repos = await caller.ado.repos({ project: TEST_PROJECT });
    const repo = repos[0];
    const tree = await caller.ado.tree({
      project: TEST_PROJECT,
      repoId: repo.id,
      branch: repo.defaultBranch,
    });
    const platformFile = tree.find(
      (t) => t.relativePath.endsWith(".platform") && t.gitObjectType === "blob"
    );
    if (platformFile) {
      const content = await caller.ado.fileContent({
        project: TEST_PROJECT,
        repoId: repo.id,
        branch: repo.defaultBranch,
        path: platformFile.relativePath,
      });
      expect(content).toHaveProperty("content");
      expect(typeof content.content).toBe("string");
      expect(content.content.length).toBeGreaterThan(0);
    }
  }, 15000);
});

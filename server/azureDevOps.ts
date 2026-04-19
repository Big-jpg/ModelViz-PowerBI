// server/azureDevOps.ts — Azure DevOps REST API client (server-side only)
import axios from "axios";

function getConfig() {
  const pat = process.env.AZURE_DEVOPS_PAT;
  const org = process.env.AZURE_DEVOPS_ORG;
  const project = process.env.AZURE_DEVOPS_PROJECT;
  if (!pat || !org) {
    throw new Error("AZURE_DEVOPS_PAT and AZURE_DEVOPS_ORG must be set");
  }
  return { pat, org, project: project ?? "" };
}

function makeClient() {
  const { pat, org } = getConfig();
  const base64 = Buffer.from(`:${pat}`).toString("base64");
  return axios.create({
    baseURL: `https://dev.azure.com/${org}`,
    headers: {
      Authorization: `Basic ${base64}`,
      "Content-Type": "application/json",
    },
    timeout: 30_000,
  });
}

// ── List repositories ──────────────────────────────────────────────
export async function listRepos(project?: string) {
  const client = makeClient();
  const proj = project ?? getConfig().project;
  const res = await client.get(`/${proj}/_apis/git/repositories?api-version=7.1`);
  return (res.data.value as any[]).map((r: any) => ({
    id: r.id as string,
    name: r.name as string,
    defaultBranch: (r.defaultBranch as string)?.replace("refs/heads/", "") ?? "main",
    url: r.webUrl as string,
  }));
}

// ── List branches for a repo ───────────────────────────────────────
export async function listBranches(project: string, repoId: string) {
  const client = makeClient();
  const res = await client.get(
    `/${project}/_apis/git/repositories/${repoId}/refs?filter=heads/&api-version=7.1`
  );
  return (res.data.value as any[]).map((b: any) => ({
    name: (b.name as string).replace("refs/heads/", ""),
    objectId: b.objectId as string,
  }));
}

// ── Get file tree (recursive items) ───────────────────────────────
export interface TreeItem {
  objectId: string;
  relativePath: string;
  gitObjectType: "blob" | "tree";
  commitId: string;
  size: number;
  url: string;
}

export async function getTree(
  project: string,
  repoId: string,
  branch: string,
  scopePath?: string
) {
  const client = makeClient();
  let url = `/${project}/_apis/git/repositories/${repoId}/items?recursionLevel=Full&versionDescriptor.version=${encodeURIComponent(branch)}&versionDescriptor.versionType=branch&api-version=7.1`;
  if (scopePath) {
    url += `&scopePath=${encodeURIComponent(scopePath)}`;
  }
  const res = await client.get(url);
  return (res.data.value as any[]).map(
    (item: any): TreeItem => ({
      objectId: item.objectId,
      relativePath: item.path,
      gitObjectType: item.gitObjectType === "tree" ? "tree" : "blob",
      commitId: item.commitId ?? "",
      size: item.size ?? 0,
      url: item.url ?? "",
    })
  );
}

// ── Get file content (text) ────────────────────────────────────────
export async function getFileContent(
  project: string,
  repoId: string,
  branch: string,
  path: string
) {
  const client = makeClient();
  const url = `/${project}/_apis/git/repositories/${repoId}/items?path=${encodeURIComponent(path)}&versionDescriptor.version=${encodeURIComponent(branch)}&versionDescriptor.versionType=branch&api-version=7.1`;
  const res = await client.get(url, {
    headers: { Accept: "application/octet-stream" },
    responseType: "text",
    transformResponse: [(data: any) => data], // prevent axios from parsing JSON
  });
  return res.data as string;
}

// ── Get latest commit for a branch (needed for push) ──────────────
export async function getLatestCommitId(
  project: string,
  repoId: string,
  branch: string
): Promise<string> {
  const client = makeClient();
  const res = await client.get(
    `/${project}/_apis/git/repositories/${repoId}/refs?filter=heads/${encodeURIComponent(branch)}&api-version=7.1`
  );
  const refs = res.data.value as any[];
  if (!refs.length) throw new Error(`Branch '${branch}' not found`);
  return refs[0].objectId as string;
}

// ── Push changes (batch commit) ────────────────────────────────────
export interface FileChange {
  /** Full path in the repo, e.g. "folder/sub/file.json" */
  path: string;
  /** New file content (UTF-8 text) */
  content: string;
  /** "edit" for existing files, "add" for new files */
  changeType: "edit" | "add";
}

export async function pushChanges(
  project: string,
  repoId: string,
  branch: string,
  changes: FileChange[],
  commitMessage: string
) {
  const client = makeClient();
  const oldObjectId = await getLatestCommitId(project, repoId, branch);

  const payload = {
    refUpdates: [
      {
        name: `refs/heads/${branch}`,
        oldObjectId,
      },
    ],
    commits: [
      {
        comment: commitMessage,
        changes: changes.map((c) => ({
          changeType: c.changeType === "add" ? 1 : 2, // 1=add, 2=edit
          item: { path: c.path },
          newContent: {
            content: c.content,
            contentType: 0, // rawText
          },
        })),
      },
    ],
  };

  const res = await client.post(
    `/${project}/_apis/git/repositories/${repoId}/pushes?api-version=7.1`,
    payload
  );
  return {
    pushId: res.data.pushId,
    commitId: res.data.commits?.[0]?.commitId ?? null,
  };
}

// ── Validate connection (lightweight) ──────────────────────────────
export async function validateConnection() {
  const { org, project } = getConfig();
  const client = makeClient();
  const res = await client.get(`/${project}/_apis/git/repositories?api-version=7.1&$top=1`);
  return {
    ok: true,
    org,
    project,
    repoCount: res.data.count ?? res.data.value?.length ?? 0,
  };
}

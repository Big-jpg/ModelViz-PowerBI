# ModelViz

A browser-based IDE for browsing and editing **Power BI PBIR report files** stored in Azure DevOps Git repositories. Built for data engineers and BI developers who need to inspect, patch, and commit report JSON without leaving the browser.

![ModelViz IDE layout — file tree, Monaco editor, staging panel](https://raw.githubusercontent.com/Big-jpg/modelviz/main/docs/screenshot-placeholder.png)

---

## Features

- **PBIR-aware file tree** — displays friendly names instead of raw GUIDs. Page `displayName` values and visual type icons are resolved by lazily fetching `page.json` and `visual.json` metadata. Rich visual labels are extracted in priority order: `objects.title` → field projections (Y, Values, Rows, Columns, …) → GUID prefix fallback.
- **Monaco editor** — full JSON editing with syntax highlighting, bracket matching, and format-on-save.
- **Staging area** — stage multiple file changes across a single repo before committing. Each staged change shows `+N / -N` line diff stats.
- **Diff view** — side-by-side Monaco diff editor so you can review every change before it lands.
- **Batch commit** — all staged changes are pushed in a single commit via the Azure DevOps Git Push API. No partial commits.
- **Upload mapping** — upload a patched `visual.json` file and ModelViz automatically resolves the correct GUID path in the repo tree.
- **Revert** — unstage any individual file change before committing.
- **Dark IDE theme** — Terminal Modernism palette with JetBrains Mono for code and paths.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 + Vite + Tailwind CSS 4 + shadcn/ui |
| Editor | Monaco Editor (`@monaco-editor/react`) |
| Layout | `react-resizable-panels` |
| RPC | tRPC 11 + TanStack Query |
| Backend | Express 4 + TypeScript |
| ADO client | Axios (server-side only, PAT never exposed to browser) |
| Routing | Wouter |
| Toasts | Sonner |
| Animations | Framer Motion |

---

## Prerequisites

- **Node.js 18+** and **pnpm** (`npm install -g pnpm`)
- An **Azure DevOps** organisation with at least one Git repository containing PBIR report files
- A **Personal Access Token (PAT)** with **Code (Read & Write)** scope

---

## Azure DevOps Setup

### 1. Create a Personal Access Token

1. Sign in to `https://dev.azure.com/{your-org}`.
2. Click your avatar (top-right) → **Personal access tokens** → **New Token**.
3. Give the token a name (e.g. `modelviz-local`).
4. Set **Expiration** to a date that suits your workflow.
5. Under **Scopes**, select **Custom defined**, then tick:
   - **Code** → **Read** and **Write**
6. Click **Create** and copy the token value immediately — it is only shown once.

> **Security note:** The PAT is stored as a server-side environment variable and is never sent to the browser. The tRPC backend proxies all Azure DevOps API calls.

### 2. Identify your Organisation and Project

- **Organisation name** — the subdomain in `https://dev.azure.com/{org}`.
- **Project name** — the name of the Azure DevOps project that contains your PBIR repos (e.g. `EnterpriseData`).

---

## Local Development

### 1. Clone the repository

```bash
git clone https://github.com/Big-jpg/modelviz.git
cd modelviz
pnpm install
```

### 2. Configure environment variables

Create a `.env` file in the project root (this file is git-ignored):

```dotenv
# .env — server-side only, never committed

# Required
AZURE_DEVOPS_PAT=your_pat_here
AZURE_DEVOPS_ORG=your_org_name
AZURE_DEVOPS_PROJECT=your_project_name

# Optional — pre-selects the ADO project in the UI on load
VITE_ADO_PROJECT=your_project_name
```

| Variable | Required | Description |
|---|---|---|
| `AZURE_DEVOPS_PAT` | Yes | Personal Access Token with Code Read & Write |
| `AZURE_DEVOPS_ORG` | Yes | Azure DevOps organisation name (subdomain) |
| `AZURE_DEVOPS_PROJECT` | Yes | Azure DevOps project name |
| `VITE_ADO_PROJECT` | No | Pre-populates the project field in the UI |

### 3. Start the development server

```bash
pnpm dev
```

Open `http://localhost:3000` in your browser.

---

## Self-Hosting (Production)

ModelViz is a single Node.js process that serves both the API and the compiled frontend. Any platform that can run a Node.js container will work.

### Build

```bash
pnpm build
```

This produces:
- `dist/index.js` — the Express server bundle
- `dist/public/` — the compiled Vite frontend assets

### Run

```bash
NODE_ENV=production \
  AZURE_DEVOPS_PAT=your_pat \
  AZURE_DEVOPS_ORG=your_org \
  AZURE_DEVOPS_PROJECT=your_project \
  node dist/index.js
```

The server listens on the port specified by the `PORT` environment variable (default `3000`).

### Docker (example)

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY . .
RUN npm install -g pnpm && pnpm install --frozen-lockfile && pnpm build
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "dist/index.js"]
```

Pass secrets at runtime via `--env` flags or your platform's secret manager — do not bake them into the image.

### Platform-specific guides

| Platform | Notes |
|---|---|
| **Railway** | Add env vars in the Railway dashboard → Variables. Set the start command to `node dist/index.js`. |
| **Render** | Create a Web Service, set Build Command to `pnpm install && pnpm build`, Start Command to `node dist/index.js`. Add env vars under Environment. |
| **Azure Container Apps** | Build a Docker image, push to ACR, deploy as a Container App. Inject secrets via Azure Key Vault references or Container App secrets. |
| **Fly.io** | `fly launch` from the project root, then `fly secrets set AZURE_DEVOPS_PAT=...` etc. |

---

## Project Structure

```
client/
  src/
    components/
      Header.tsx        ← Repo/branch selector toolbar
      FileTree.tsx      ← PBIR-aware explorer with friendly names
      EditorPanel.tsx   ← Monaco JSON editor
      StagingPanel.tsx  ← Staged changes, diff trigger, commit
      DiffViewer.tsx    ← Monaco side-by-side diff
    lib/
      store.ts          ← React context state (AppState, appReducer)
      pbir.ts           ← Pure PBIR tree utilities (buildTree, enrichNodeFromJson)
      trpc.ts           ← tRPC client binding
    pages/
      Home.tsx          ← Full-screen IDE shell
server/
  azureDevOps.ts        ← ADO REST client (PAT lives here, server-side only)
  routers.ts            ← tRPC procedures (repos, branches, tree, fileContent, push)
shared/                 ← Shared constants and types
```

---

## Running Tests

```bash
pnpm test
```

The test suite includes:

- **Unit tests** — PBIR tree building (`buildTree`, `enrichNodeFromJson`, `sortTree`, `extractVisualLabel`) with no network dependency.
- **Integration tests** — Azure DevOps API connectivity (`ado.repos`, `ado.branches`, `ado.tree`, `ado.fileContent`). These require the three `AZURE_DEVOPS_*` env vars to be set and will hit the live ADO API.

To run only the unit tests (no ADO credentials needed):

```bash
pnpm test -- --testPathPattern="pbir|modelviz" --testNamePattern="buildTree|enrichNode|sortTree"
```

---

## PBIR File Structure Reference

ModelViz is designed around the PBIR (Power BI Report) format used in Fabric/PBIP workspaces:

```
ReportName.Report/
  definition/
    pages/
      {page-guid}/
        page.json          ← contains displayName
        visuals/
          {visual-guid}/
            visual.json    ← contains visualType, objects.title, queryState
```

The file tree resolves GUIDs to human-readable labels using the following priority:

1. `visual.json` → `vcObjects.title[0].properties.text.expr.Literal.Value` (stripped of quotes)
2. `visual.json` → `queryState` field projections in order: Y → Values → Rows → Columns → Category → X → Series → Details
3. `visual.json` → `HierarchyLevel.Level` (for slicer hierarchies)
4. First 8 characters of the GUID

---

## Contributing

Pull requests are welcome. For significant changes, open an issue first to discuss the approach.

---

## Licence

MIT

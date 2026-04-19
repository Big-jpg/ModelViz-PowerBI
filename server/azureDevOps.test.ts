// server/azureDevOps.test.ts — Validate Azure DevOps PAT connectivity
// Requires AZURE_DEVOPS_PAT, AZURE_DEVOPS_ORG, and AZURE_DEVOPS_PROJECT env vars.
import { describe, expect, it } from "vitest";
import { validateConnection, listRepos } from "./azureDevOps";

describe("Azure DevOps PAT validation", { timeout: 15000 }, () => {
  it("should connect to Azure DevOps and confirm org/project", async () => {
    const result = await validateConnection();
    expect(result.ok).toBe(true);
    // Values are driven by AZURE_DEVOPS_ORG / AZURE_DEVOPS_PROJECT env vars
    expect(typeof result.org).toBe("string");
    expect(result.org.length).toBeGreaterThan(0);
    expect(result.repoCount).toBeGreaterThan(0);
  });

  it("should list repos from the project", async () => {
    const repos = await listRepos();
    expect(Array.isArray(repos)).toBe(true);
    expect(repos.length).toBeGreaterThan(0);
    expect(repos[0]).toHaveProperty("id");
    expect(repos[0]).toHaveProperty("name");
  });
});

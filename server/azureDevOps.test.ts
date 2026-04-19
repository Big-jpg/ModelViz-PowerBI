// server/azureDevOps.test.ts — Validate Azure DevOps PAT connectivity
import { describe, expect, it } from "vitest";
import { validateConnection, listRepos } from "./azureDevOps";

describe("Azure DevOps PAT validation", { timeout: 15000 }, () => {
  it("should connect to Azure DevOps and confirm org/project", async () => {
    const result = await validateConnection();
    expect(result.ok).toBe(true);
    expect(result.org).toBe("ATOMSUPPLY");
    expect(result.project).toBe("EnterpriseData");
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

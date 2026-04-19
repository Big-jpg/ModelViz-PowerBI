// server/extractVisualLabel.test.ts — Unit tests for the visual label extraction logic
// We test the pure function logic inline here since it lives in a client component.
// These tests mirror the exact priority logic in FileTree.tsx:extractVisualLabel.

import { describe, it, expect } from "vitest";

/**
 * Inline copy of the extractVisualLabel function for unit testing.
 * Keep in sync with client/src/components/FileTree.tsx.
 */
function extractVisualLabel(
  parsed: Record<string, unknown>,
  visualType: string,
  guid: string
): string {
  const fallback = `${visualType} (${guid.substring(0, 8)}...)`;

  try {
    // 1. User-set title via vcObjects
    const vcObjects = (parsed as any)?.visual?.objects?.title;
    if (Array.isArray(vcObjects) && vcObjects.length > 0) {
      const titleProp = vcObjects[0]?.properties?.text?.expr?.Literal?.Value;
      if (typeof titleProp === "string" && titleProp.trim()) {
        const cleaned = titleProp.replace(/^'(.*)'$/, "$1").trim();
        if (cleaned) return `${visualType} — ${cleaned}`;
      }
    }

    // 2. First projection displayName from any queryState bucket
    const queryState = (parsed as any)?.visual?.query?.queryState;
    if (queryState && typeof queryState === "object") {
      const bucketPriority = ["Y", "Values", "Category", "Rows", "Columns", "X", "Series", "Details"];
      for (const bucket of bucketPriority) {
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

      // Fallback: any bucket
      for (const bucket of Object.keys(queryState)) {
        const projections = queryState[bucket]?.projections;
        if (Array.isArray(projections) && projections.length > 0) {
          const first = projections[0];
          const displayName: string =
            first?.displayName ||
            first?.field?.Measure?.Property ||
            first?.field?.Column?.Property ||
            "";
          if (displayName.trim()) {
            return `${visualType} — ${displayName.trim()}`;
          }
        }
      }
    }
  } catch {
    // fall through
  }

  return fallback;
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe("extractVisualLabel", () => {
  const GUID = "2a72c7518e0ea8896464abcdef012345";
  const SHORT = GUID.substring(0, 8);

  it("returns fallback when parsed object is empty", () => {
    const result = extractVisualLabel({}, "slicer", GUID);
    expect(result).toBe(`slicer (${SHORT}...)`);
  });

  it("priority 1: uses vcObjects title when present (with single-quote stripping)", () => {
    const parsed = {
      visual: {
        objects: {
          title: [
            {
              properties: {
                text: {
                  expr: {
                    Literal: { Value: "'Fiscal Quarter'" },
                  },
                },
              },
            },
          ],
        },
      },
    };
    expect(extractVisualLabel(parsed, "slicer", GUID)).toBe("slicer — Fiscal Quarter");
  });

  it("priority 1: uses vcObjects title without quotes when not quoted", () => {
    const parsed = {
      visual: {
        objects: {
          title: [
            {
              properties: {
                text: {
                  expr: {
                    Literal: { Value: "Contract Spend" },
                  },
                },
              },
            },
          ],
        },
      },
    };
    expect(extractVisualLabel(parsed, "lineClusteredColumnComboChart", GUID)).toBe(
      "lineClusteredColumnComboChart — Contract Spend"
    );
  });

  it("priority 2: falls through to Y-axis projection displayName when no title", () => {
    const parsed = {
      visual: {
        query: {
          queryState: {
            Y: {
              projections: [
                {
                  displayName: "Sales $",
                  queryRef: "Local Measures.Sales $ T12 Monthly",
                  field: { Measure: { Property: "Sales $ T12 Monthly" } },
                },
              ],
            },
          },
        },
      },
    };
    expect(extractVisualLabel(parsed, "lineClusteredColumnComboChart", GUID)).toBe(
      "lineClusteredColumnComboChart — Sales $"
    );
  });

  it("priority 2: uses Measure.Property when displayName is absent", () => {
    const parsed = {
      visual: {
        query: {
          queryState: {
            Y: {
              projections: [
                {
                  field: { Measure: { Property: "Total Sales (Last 4 FQ)" } },
                },
              ],
            },
          },
        },
      },
    };
    expect(extractVisualLabel(parsed, "clusteredColumnChart", GUID)).toBe(
      "clusteredColumnChart — Total Sales (Last 4 FQ)"
    );
  });

  it("priority 2: uses Category bucket for slicers", () => {
    const parsed = {
      visual: {
        query: {
          queryState: {
            Category: {
              projections: [
                {
                  displayName: "Fiscal Quarter",
                  field: { Column: { Property: "FiscalQuarterLabel" } },
                },
              ],
            },
          },
        },
      },
    };
    expect(extractVisualLabel(parsed, "slicer", GUID)).toBe("slicer — Fiscal Quarter");
  });

  it("priority 2: Y bucket takes precedence over Category bucket", () => {
    const parsed = {
      visual: {
        query: {
          queryState: {
            Category: {
              projections: [{ displayName: "Month" }],
            },
            Y: {
              projections: [{ displayName: "Sales $" }],
            },
          },
        },
      },
    };
    expect(extractVisualLabel(parsed, "lineClusteredColumnComboChart", GUID)).toBe(
      "lineClusteredColumnComboChart — Sales $"
    );
  });

  it("priority 2: Values bucket used for slicers (real PBIR shape)", () => {
    const parsed = {
      visual: {
        query: {
          queryState: {
            Values: {
              projections: [
                {
                  displayName: "Customer Parent",
                  field: { Column: { Expression: { SourceRef: { Entity: "customers" } }, Property: "Customer_ParentName" } },
                },
              ],
            },
          },
        },
      },
    };
    expect(extractVisualLabel(parsed, "slicer", GUID)).toBe("slicer — Customer Parent");
  });

  it("priority 2: HierarchyLevel.Level used when displayName is empty", () => {
    const parsed = {
      visual: {
        query: {
          queryState: {
            Rows: {
              projections: [
                {
                  displayName: "",
                  field: {
                    HierarchyLevel: {
                      Expression: { Hierarchy: { Expression: { SourceRef: { Entity: "customers" } }, Hierarchy: "Customer_ParentName Hierarchy" } },
                      Level: "Customer Parent Level 1 Name",
                    },
                  },
                },
              ],
            },
          },
        },
      },
    };
    expect(extractVisualLabel(parsed, "pivotTable", GUID)).toBe("pivotTable — Customer Parent Level 1 Name");
  });

  it("priority 1 beats priority 2 when both are present", () => {
    const parsed = {
      visual: {
        objects: {
          title: [
            {
              properties: {
                text: { expr: { Literal: { Value: "'Off Contract Spend'" } } },
              },
            },
          ],
        },
        query: {
          queryState: {
            Y: {
              projections: [{ displayName: "Sales $" }],
            },
          },
        },
      },
    };
    expect(extractVisualLabel(parsed, "lineClusteredColumnComboChart", GUID)).toBe(
      "lineClusteredColumnComboChart — Off Contract Spend"
    );
  });

  it("returns fallback when title is empty string", () => {
    const parsed = {
      visual: {
        objects: {
          title: [
            {
              properties: {
                text: { expr: { Literal: { Value: "''" } } },
              },
            },
          ],
        },
      },
    };
    expect(extractVisualLabel(parsed, "slicer", GUID)).toBe(`slicer (${SHORT}...)`);
  });

  it("does not throw on malformed nested objects", () => {
    const parsed = {
      visual: {
        objects: { title: "not-an-array" },
        query: { queryState: null },
      },
    };
    expect(() => extractVisualLabel(parsed, "slicer", GUID)).not.toThrow();
    expect(extractVisualLabel(parsed, "slicer", GUID)).toBe(`slicer (${SHORT}...)`);
  });
});

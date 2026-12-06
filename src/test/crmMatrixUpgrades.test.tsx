import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { portfolioData } from "@/data/portfolioData";
import {
  computePendingDiffs,
  PendingChangesDrawer,
  PortfolioBackupAndStarterPanel,
  PortfolioHealthCheckPanel,
} from "@/components/cms/CrmMatrixUpgrades";

describe("CRM Matrix Upgrades", () => {
  it("computes modified sections cleanly and renders Before/After diff with Save All & Discard", () => {
    const modified = {
      ...portfolioData,
      hero: { ...portfolioData.hero, headline: "Updated Headline" },
      blog: [],
    };

    const diffs = computePendingDiffs(portfolioData, modified);
    expect(diffs.map((d) => d.key)).toContain("hero");
    expect(diffs.map((d) => d.key)).toContain("blog");

    const onRevertSection = vi.fn();
    const onSaveAll = vi.fn(async () => {});

    render(
      <PendingChangesDrawer
        open={true}
        onClose={() => {}}
        diffs={diffs}
        isSaving={false}
        onRevertSection={onRevertSection}
        onSaveAll={onSaveAll}
      />
    );

    fireEvent.click(screen.getByText("Hero & Headlines"));
    expect(screen.getByText(/Updated Headline/)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /Discard/i })[0]);
    expect(onRevertSection).toHaveBeenCalledWith("hero");

    fireEvent.click(screen.getByRole("button", { name: /Save All/i }));
    expect(onSaveAll).toHaveBeenCalledTimes(1);
  });

  it("requires two-step confirmation before wiping starter content", () => {
    const onWipeStarterData = vi.fn();
    render(
      <PortfolioBackupAndStarterPanel
        previewData={portfolioData}
        onImportBundle={() => {}}
        onWipeStarterData={onWipeStarterData}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Clear Sample Content/i }));
    expect(onWipeStarterData).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Confirm Wipe/i }));
    expect(onWipeStarterData).toHaveBeenCalledTimes(1);
  });

  it("reports missing project links and duplicate blog slugs in Health Check", () => {
    const sample = {
      ...portfolioData,
      projects: [{ id: 1, title: "Demo", category: [], description: "d", tech: [] }],
      blog: [
        { id: 1, title: "A", slug: "dup-slug", content: "x", category: "Notes", date: "2026-01-01" },
        { id: 2, title: "B", slug: "dup-slug", content: "y", category: "Notes", date: "2026-01-02" },
      ],
    };

    render(<PortfolioHealthCheckPanel previewData={sample as any} />);
    expect(screen.getByText(/1 project\(s\) missing GitHub\/Live URL/i)).toBeInTheDocument();
    expect(screen.getByText(/1 duplicate slug/i)).toBeInTheDocument();
  });
});

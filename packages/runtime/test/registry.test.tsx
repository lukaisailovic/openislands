import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ActivityCalendar } from "../src/islands/ActivityCalendar.js";
import { BreakdownTreemap } from "../src/islands/BreakdownTreemap.js";
import { CategoryBar } from "../src/islands/CategoryBar.js";
import { CategoryCombo } from "../src/islands/CategoryCombo.js";
import { CategoryPie } from "../src/islands/CategoryPie.js";
import { CompareRadar } from "../src/islands/CompareRadar.js";
import { CorrelationScatter } from "../src/islands/CorrelationScatter.js";
import { CustomPlaceholder } from "../src/islands/CustomPlaceholder.js";
import { DistributionHeatmap } from "../src/islands/DistributionHeatmap.js";
import { FunnelSteps } from "../src/islands/FunnelSteps.js";
import { GaugeGoal } from "../src/islands/GaugeGoal.js";
import { GaugeMeter } from "../src/islands/GaugeMeter.js";
import { GaugeRings } from "../src/islands/GaugeRings.js";
import { MapChoropleth } from "../src/islands/MapChoropleth.js";
import { MetricKpi } from "../src/islands/MetricKpi.js";
import { MetricScorecard } from "../src/islands/MetricScorecard.js";
import { NoteCard } from "../src/islands/NoteCard.js";
import { RankList } from "../src/islands/RankList.js";
import { SearchBox } from "../src/islands/SearchBox.js";
import { BoardKanban } from "../src/islands/BoardKanban.js";
import { StatusGrid } from "../src/islands/StatusGrid.js";
import { TableGrid } from "../src/islands/TableGrid.js";
import { TimeseriesLine } from "../src/islands/TimeseriesLine.js";
import { WaterfallBars } from "../src/islands/WaterfallBars.js";
import { islandNeedsData, resolveRenderer } from "../src/islands/registry.js";
import { loadLazyRenderer } from "./lazyRenderer.js";

const goalGauge = (value: number) => (
  <GaugeGoal
    config={{ type: "gauge.goal", dataset: "macros", goals: [{ value: "kcal", goal: { min: "low", max: "high" }, label: "kcal", format: "int" }] }}
    data={{ dataset: "macros", columns: [], rows: [{ kcal: value, low: 2200, high: 2600 }] }}
  />
);

describe("island registry", () => {
  it("resolves the distribution.heatmap renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("distribution.heatmap"))).toBe(DistributionHeatmap);
  });

  it("resolves the activity.calendar renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("activity.calendar"))).toBe(ActivityCalendar);
  });

  it("resolves the funnel.steps renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("funnel.steps"))).toBe(FunnelSteps);
  });

  it("resolves the rank.list renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("rank.list"))).toBe(RankList);
  });

  it("resolves the compare.radar renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("compare.radar"))).toBe(CompareRadar);
  });

  it("resolves the metric.scorecard renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("metric.scorecard"))).toBe(MetricScorecard);
  });

  it("resolves the map.choropleth renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("map.choropleth"))).toBe(MapChoropleth);
  });
  it("resolves ported built-in renderers", async () => {
    expect(await loadLazyRenderer(resolveRenderer("note.card"))).toBe(NoteCard);
    expect(await loadLazyRenderer(resolveRenderer("table.grid"))).toBe(TableGrid);
  });

  it("resolves the chart renderers", async () => {
    expect(await loadLazyRenderer(resolveRenderer("metric.kpi"))).toBe(MetricKpi);
    expect(await loadLazyRenderer(resolveRenderer("timeseries.line"))).toBe(TimeseriesLine);
    expect(await loadLazyRenderer(resolveRenderer("breakdown.treemap"))).toBe(BreakdownTreemap);
  });

  it("resolves the category.bar renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("category.bar"))).toBe(CategoryBar);
  });

  it("resolves the category.combo renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("category.combo"))).toBe(CategoryCombo);
  });

  it("resolves the waterfall.bars renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("waterfall.bars"))).toBe(WaterfallBars);
  });

  it("resolves the category.pie renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("category.pie"))).toBe(CategoryPie);
  });

  it("resolves the correlation.scatter renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("correlation.scatter"))).toBe(CorrelationScatter);
  });

  it("resolves the gauge.rings renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("gauge.rings"))).toBe(GaugeRings);
  });

  it("resolves the gauge.goal renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("gauge.goal"))).toBe(GaugeGoal);
  });

  it("resolves the gauge.meter renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("gauge.meter"))).toBe(GaugeMeter);
  });

  it("resolves the status.grid renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("status.grid"))).toBe(StatusGrid);
  });

  it("resolves the board.kanban renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("board.kanban"))).toBe(BoardKanban);
  });

  it("resolves the search.box renderer", async () => {
    expect(await loadLazyRenderer(resolveRenderer("search.box"))).toBe(SearchBox);
  });

  it("resolves unknown custom types to the placeholder", () => {
    expect(resolveRenderer("gauge.ring")).toBe(CustomPlaceholder);
  });

  it("knows which islands need a data query", () => {
    expect(islandNeedsData("note.card")).toBe(false);
    expect(islandNeedsData("source.doc")).toBe(false);
    expect(islandNeedsData("table.grid")).toBe(true);
    expect(islandNeedsData("metric.kpi")).toBe(true);
    expect(islandNeedsData("gauge.rings")).toBe(true);
    expect(islandNeedsData("board.kanban")).toBe(true);
  });

  it("renders the placeholder naming the custom type", () => {
    render(<CustomPlaceholder config={{ type: "gauge.ring" }} />);
    expect(screen.getByText("Custom island")).toBeInTheDocument();
    expect(screen.getByText("gauge.ring").tagName).toBe("CODE");
  });

  it("renders labeled table headers from the manifest column spec", () => {
    render(
      <TableGrid
        config={{ type: "table.grid", dataset: "d", columns: [{ field: "name", label: "Name" }] }}
        data={{ dataset: "d", columns: [], rows: [{ name: "BTC" }] }}
      />,
    );
    expect(screen.getByText("Name")).toBeInTheDocument();
    expect(screen.getByText("BTC")).toBeInTheDocument();
  });

  it("renders gauge.rings legend from the last row, resolving string and numeric maxes", () => {
    render(
      <GaugeRings
        config={{
          type: "gauge.rings",
          dataset: "macros",
          rings: [
            { value: "protein_g", max: "protein_goal_g", label: "Protein" },
            { value: "carb_g", max: 250 },
          ],
        }}
        data={{
          dataset: "macros",
          columns: [],
          rows: [
            { protein_g: 10, protein_goal_g: 180, carb_g: 1 },
            { protein_g: 120, protein_goal_g: 180, carb_g: 200 },
          ],
        }}
      />,
    );
    expect(screen.getByText("Protein")).toBeInTheDocument();
    expect(screen.getByText("120 / 180")).toBeInTheDocument();
    expect(screen.getByText("carb_g")).toBeInTheDocument();
    expect(screen.getByText("200 / 250")).toBeInTheDocument();
  });

  it("renders an over-budget atMost ring in a danger tone", () => {
    const { container } = render(
      <GaugeRings
        config={{
          type: "gauge.rings",
          dataset: "macros",
          rings: [{ value: "sat_fat_g", max: "sat_fat_limit_g", label: "Sat fat", direction: "atMost" }],
        }}
        data={{
          dataset: "macros",
          columns: [],
          rows: [{ sat_fat_g: 22, sat_fat_limit_g: 18 }],
        }}
      />,
    );
    expect(screen.getByText("22 / 18")).toBeInTheDocument();
    expect(container.querySelector('circle[stroke="#ff375f"]')).not.toBeNull();
  });

  it("keeps an under-budget atMost ring on its palette tone", () => {
    const { container } = render(
      <GaugeRings
        config={{
          type: "gauge.rings",
          dataset: "macros",
          rings: [{ value: "sat_fat_g", max: "sat_fat_limit_g", label: "Sat fat", direction: "atMost", color: "#34c759" }],
        }}
        data={{
          dataset: "macros",
          columns: [],
          rows: [{ sat_fat_g: 12, sat_fat_limit_g: 18 }],
        }}
      />,
    );
    expect(container.querySelector('circle[stroke="#ff375f"]')).toBeNull();
    expect(container.querySelector('circle[stroke="#34c759"]')).not.toBeNull();
  });

  it("renders gauge.goal within its band as success, off the last row", () => {
    render(goalGauge(2400));
    const gauge = screen.getByTestId("gauge-goal-ring");
    expect(gauge.dataset.status).toBe("within");
    expect(screen.getByText("Within goal")).toBeInTheDocument();
    expect(screen.getByText("2,400")).toBeInTheDocument();
  });

  it("renders gauge.goal below the band as warning", () => {
    render(goalGauge(1800));
    expect(screen.getByTestId("gauge-goal-ring").dataset.status).toBe("under");
    expect(screen.getByText("Under goal")).toBeInTheDocument();
  });

  it("renders gauge.goal above the band as danger", () => {
    render(goalGauge(3000));
    expect(screen.getByTestId("gauge-goal-ring").dataset.status).toBe("over");
    expect(screen.getByText("Over goal")).toBeInTheDocument();
  });

  it("treats a single lower bound as satisfied at or above it", () => {
    render(
      <GaugeGoal
        config={{ type: "gauge.goal", dataset: "d", goals: [{ value: "v", goal: { min: "g" } }] }}
        data={{ dataset: "d", columns: [], rows: [{ v: 80, g: 100 }, { v: 120, g: 100 }] }}
      />,
    );
    expect(screen.getByTestId("gauge-goal-ring").dataset.status).toBe("within");
  });

  it("renders gauge.meter bars from the last row with per-meter colors", () => {
    const { container } = render(
      <GaugeMeter
        config={{
          type: "gauge.meter",
          dataset: "usage",
          meters: [
            { value: "used_gb", max: "quota_gb", label: "Storage", color: "#34c759" },
            { value: "req", max: 1000 },
          ],
        }}
        data={{
          dataset: "usage",
          columns: [],
          rows: [
            { used_gb: 10, quota_gb: 100, req: 1 },
            { used_gb: 65, quota_gb: 100, req: 750 },
          ],
        }}
      />,
    );
    expect(screen.getByText("Storage")).toBeInTheDocument();
    expect(screen.getByText("65 / 100")).toBeInTheDocument();
    expect(screen.getByText("req")).toBeInTheDocument();
    expect(screen.getByText("750 / 1000")).toBeInTheDocument();
    expect(container.querySelector('[style*="--gauge-meter-color: #34c759"]')).not.toBeNull();
  });

  it("renders search.box and drops down case-insensitive matches across fields", async () => {
    render(
      <SearchBox
        config={{ type: "search.box", dataset: "tracks", fields: ["name", "artist"], titleField: "name", detail: "artist", placeholder: "Find a track", limit: 10 }}
        data={{
          dataset: "tracks",
          columns: [{ name: "name", type: "string" }, { name: "artist", type: "string" }],
          rows: [
            { name: "Alpha", artist: "Ann" },
            { name: "Beta", artist: "Bob" },
            { name: "Gamma", artist: "alphaville" },
          ],
        }}
      />,
    );
    const input = screen.getByPlaceholderText("Find a track");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "ALPHA" } });
    expect(await screen.findByText("Alpha")).toBeInTheDocument();
    expect(screen.getByText("Gamma")).toBeInTheDocument(); // matched via the artist field
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();
  });

  it("caps search.box results at the configured limit", async () => {
    const rows = Array.from({ length: 5 }, (_, i) => ({ name: `Track ${i}` }));
    render(
      <SearchBox
        config={{ type: "search.box", dataset: "tracks", fields: ["name"], titleField: "name", limit: 2 }}
        data={{ dataset: "tracks", columns: [{ name: "name", type: "string" }], rows }}
      />,
    );
    const input = screen.getByPlaceholderText("Search…");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "track" } });
    expect(await screen.findByText("Track 0")).toBeInTheDocument();
    expect(screen.getByText("Track 1")).toBeInTheDocument();
    expect(screen.queryByText("Track 2")).not.toBeInTheDocument();
  });

  it("renders note.card markdown", () => {
    render(<NoteCard config={{ type: "note.card", markdown: "# Heading\n\n- one\n- two" }} />);
    expect(screen.getByText("Heading")).toBeInTheDocument();
    expect(screen.getByText("one")).toBeInTheDocument();
  });
});

/**
 * @openislands/schema — the single source of truth.
 *
 * One Zod schema per concept gives us three outputs from one definition:
 *   1. runtime validation (`validateManifest`)
 *   2. TypeScript types (`Manifest`, `Island`, ...)
 *   3. published JSON Schema (`jsonSchemaFor`, `manifestJsonSchema`) for editor
 *      autocomplete and agent grounding.
 *
 * The manifest schema is deliberately *structural only* — no transforms, no
 * refinements that can't be represented in JSON Schema. Data transforms live in
 * the SQL/compiler layer, not here, so the published JSON Schema stays lossless.
 */
import { z } from "zod";

/** A layout span in a 12-column grid. */
const Span = z.number().int().min(1).max(12).optional();

/** The display formats a numeric value can be rendered in. */
export const ValueFormat = z
  .union([
    z.enum([
      "usd",
      "eur",
      "gbp",
      "jpy",
      "int",
      "decimal",
      "pct",
      "compact",
      "kg",
      "bytes",
      "duration",
      "date",
      "datetime",
      "time",
      "month",
    ]),
    z.string().regex(/^currency:[A-Za-z]{3}$/, "currency code must be 'currency:' + a 3-letter ISO code, e.g. currency:RSD"),
  ])
  .describe(
    "Display format for a value. Currency: usd, eur, gbp, jpy. Number: int, decimal, pct (a 0–1 fraction shown as a %), compact (1.2K). Unit: kg, bytes (1024-scale), duration (a number of seconds → 1h 5m). Date/time: date, datetime, time, month. Omit for a plain number with up to 2 decimals. For any other ISO 4217 currency use 'currency:<CODE>' (e.g. currency:RSD). See the Value formats reference (/reference/value-formats).",
  );
export type ValueFormat = z.infer<typeof ValueFormat>;

const baseFields = {
  id: z.string().optional(),
  title: z.string().optional(),
  span: Span,
};

// --- The built-in islands -------------------------------------------------------
// Each is a stable, code-backed component with a typed config. An agent moves and
// configures instances; it never writes the rendering code.

export const MetricKpi = z.object({
  type: z.literal("metric.kpi"),
  ...baseFields,
  dataset: z.string(),
  value: z.string().describe("field holding the headline value"),
  compareTo: z.string().default("none").describe("'prev', 'none', or a field name"),
  target: z.string().optional().describe("field holding a target to compare against"),
  unit: z.string().optional(),
  format: ValueFormat.optional(),
  color: z.string().optional().describe("6-digit hex color (e.g. \"#22C55E\") for the sparkline, overriding the default palette"),
}).describe("A single headline number, optionally with a delta vs the previous row or a target — use for at-a-glance KPIs.");

export const ScorecardStat = z.object({
  value: z.string().describe("field holding the stat's value, read off the last row"),
  label: z.string().optional().describe("label above the value; defaults to the field name"),
  format: ValueFormat.optional(),
  unit: z.string().optional().describe("small unit suffix after the value"),
  compareTo: z
    .enum(["prev", "none"])
    .default("none")
    .describe("'prev' adds a delta vs the previous row"),
});
export type ScorecardStat = z.infer<typeof ScorecardStat>;

export const MetricScorecard = z.object({
  type: z.literal("metric.scorecard"),
  ...baseFields,
  dataset: z.string(),
  stats: z.array(ScorecardStat).min(1).describe("the stats to show, each read off the last row"),
  columns: z.number().int().min(1).max(6).optional().describe("fixed grid column count; defaults to responsive"),
}).describe("A compact scorecard of several KPIs off the last row — use for a tidy row of related numbers, each with an optional delta vs the previous row.");

export const TimeseriesLine = z.object({
  type: z.literal("timeseries.line"),
  ...baseFields,
  dataset: z.string(),
  x: z.string().describe("date/time field"),
  y: z.union([z.string(), z.array(z.string())]).describe("numeric field(s)"),
  series: z.string().optional().describe("field to split series by"),
  colors: z
    .array(z.string())
    .optional()
    .describe("CSS colors per y field (or per series value, in first-seen order), overriding the default palette"),
  options: z
    .object({
      area: z.boolean().default(false),
      goalField: z.string().optional(),
      seriesPicker: z
        .boolean()
        .optional()
        .describe("force or disable the series picker; defaults to automatic when a series field yields many values"),
    })
    .optional(),
}).describe("A line chart over time — use for trends; supports multiple y fields, a series split, and a goal line.");

export const CategoryBar = z.object({
  type: z.literal("category.bar"),
  ...baseFields,
  dataset: z.string(),
  x: z.string().describe("category field"),
  y: z.string().describe("numeric field"),
  group: z.string().optional(),
  stacked: z.boolean().default(false),
  colors: z
    .array(z.string())
    .optional()
    .describe("CSS colors per series (group value or y field), overriding the default palette"),
}).describe("A bar chart across categories — use to compare discrete groups; supports grouped or stacked bars.");

export const CategoryCombo = z.object({
  type: z.literal("category.combo"),
  ...baseFields,
  dataset: z.string(),
  x: z.string().describe("category or date field (x axis)"),
  bars: z.union([z.string(), z.array(z.string())]).describe("numeric field(s) drawn as bars on the primary y-axis"),
  lines: z.union([z.string(), z.array(z.string())]).describe("numeric field(s) drawn as lines on the secondary y-axis"),
  stacked: z.boolean().default(false).describe("stack the bar series into one bar per category"),
  colors: z
    .array(z.string())
    .optional()
    .describe("CSS colors per series (bars first, then lines), overriding the default palette"),
  format: ValueFormat.optional().describe("format for the primary (bar) y-axis"),
  lineFormat: ValueFormat.optional().describe("format for the secondary (line) y-axis"),
}).describe("A dual-axis chart: bars on the primary axis, lines on a secondary axis — use to compare a level against a rate (revenue vs margin, volume vs price).");

export const WaterfallBars = z.object({
  type: z.literal("waterfall.bars"),
  ...baseFields,
  dataset: z.string(),
  label: z.string().describe("step-name field (x axis)"),
  value: z.string().describe("signed delta per step; for a total/anchor row, its absolute level"),
  kind: z.string().optional().describe('field marking anchor rows: a row whose value here is "total" draws as an absolute bar from zero (opening/closing/subtotal). Omit to make every row a delta.'),
  colors: z
    .object({ increase: z.string().optional(), decrease: z.string().optional(), total: z.string().optional() })
    .optional()
    .describe("CSS colors per tone, overriding the defaults (increase green, decrease red, total neutral)"),
  format: ValueFormat.optional(),
}).describe("A waterfall / bridge chart — use for a P&L walk or variance: an opening anchor, signed +/− steps that accumulate, and closing anchors. Mark anchor rows via a kind field whose value is \"total\".");

export const DivergenceBars = z.object({
  type: z.literal("divergence.bars"),
  ...baseFields,
  dataset: z.string(),
  x: z.string().describe("category or date field (x axis) — one bar per row"),
  value: z
    .string()
    .describe(
      "signed numeric field: the bar rises above the zero baseline for positive values and drops below it for negative. Rows with a null or non-numeric value are skipped. Pre-compute the difference in SQL to diverge from a non-zero target.",
    ),
  buckets: z
    .array(
      z.object({
        gte: z.number().optional().describe("inclusive lower bound of the band; omit for an open lower end"),
        lt: z.number().optional().describe("exclusive upper bound of the band; omit for an open upper end"),
        color: z.string().describe("CSS color for bars whose value falls in this band"),
        label: z
          .string()
          .optional()
          .describe("legend label for this band; give every bucket a label to show a legend, omit on all to hide it"),
      }),
    )
    .optional()
    .describe(
      "color each bar by the value band it falls in — e.g. surplus tiers green, deficit tiers red. Bands are matched top-to-bottom with half-open bounds [gte, lt); a value matching none renders neutral grey. Omit entirely for a default green-positive / red-negative two-tone.",
    ),
  format: ValueFormat.optional(),
}).describe(
  "A diverging bar chart: one signed bar per category extending above or below a zero baseline, optionally colored by which value band it falls into. Use for deviation from a reference — daily calorie surplus/deficit, budget variance, net cash flow, sentiment, temperature anomaly. Pick this over category.bar when values are signed and the up/down direction is the message, and over waterfall.bars when each bar stands on its own rather than accumulating into a running total.",
);
export type DivergenceBars = z.infer<typeof DivergenceBars>;

export const BreakdownTreemap = z.object({
  type: z.literal("breakdown.treemap"),
  ...baseFields,
  dataset: z.string(),
  label: z.string(),
  value: z.string(),
  parent: z.string().optional().describe("field for hierarchy parent"),
  colors: z
    .array(z.string())
    .optional()
    .describe("CSS colors cycled across top-level nodes, overriding the default palette"),
}).describe("A treemap of part-to-whole composition — use to show how a total splits across (optionally hierarchical) parts.");

export const MapChoropleth = z.object({
  type: z.literal("map.choropleth"),
  ...baseFields,
  dataset: z.string(),
  region: z.string().describe("field holding each row's region name, matching the map's region names (e.g. a country name like \"France\")"),
  value: z.string().describe("numeric field mapped to each region's color"),
  map: z.string().default("world").describe("the registered map name"),
  colors: z
    .array(z.string())
    .optional()
    .describe("gradient color stops, overriding the default"),
  format: ValueFormat.optional(),
}).describe("A geographic choropleth — use to shade regions (world countries) by a value; region names must match the map's names. Local-first: the map ships as vendored GeoJSON, no network.");

export const CompareRadar = z.object({
  type: z.literal("compare.radar"),
  ...baseFields,
  dataset: z.string(),
  metrics: z.array(z.string()).min(1).describe("numeric fields, one radar axis each"),
  series: z.string().optional().describe("field naming each polygon (one per row); omitted numbers them Series 1, 2, …"),
  max: z.number().optional().describe("fixed max for every axis; omitted maxes each axis at its metric's peak"),
  colors: z
    .array(z.string())
    .optional()
    .describe("CSS colors per polygon, overriding the default palette"),
  format: ValueFormat.optional(),
}).describe("A radar (spider) chart — use to compare entities across several metrics at once; each metric is an axis, each row a polygon.");

export const FunnelSteps = z.object({
  type: z.literal("funnel.steps"),
  ...baseFields,
  dataset: z.string(),
  label: z.string().describe("stage-name field"),
  value: z.string().describe("numeric field — the count at each stage"),
  sort: z
    .enum(["none", "ascending", "descending"])
    .default("none")
    .describe("funnel ordering; 'none' keeps the declared row order"),
  colors: z
    .array(z.string())
    .optional()
    .describe("CSS colors per stage, overriding the default palette"),
  format: ValueFormat.optional(),
}).describe("A funnel of sequential stages — use for conversion or drop-off; each stage's width is its share, ordered by the rows unless sort is set.");

export const RankList = z.object({
  type: z.literal("rank.list"),
  ...baseFields,
  dataset: z.string(),
  label: z.string().describe("field naming each row"),
  value: z.string().describe("numeric field the rows are ranked by"),
  limit: z.number().int().positive().default(10).describe("max rows shown"),
  sort: z.enum(["descending", "ascending"]).default("descending").describe("rank order by value"),
  secondary: z.string().optional().describe("optional field shown beside each row's value"),
  color: z.string().optional().describe("CSS color for the bars, overriding the default accent"),
  format: ValueFormat.optional(),
}).describe("A ranked Top-N list with proportional bars — use for leaderboards: top products, customers, errors, or movers.");

export const ActivityCalendar = z.object({
  type: z.literal("activity.calendar"),
  ...baseFields,
  dataset: z.string(),
  date: z.string().describe("date field — any parseable date or timestamp"),
  value: z.string().describe("numeric field mapped to the day's color intensity"),
  colors: z
    .array(z.string())
    .optional()
    .describe("gradient color stops, overriding the default"),
  format: ValueFormat.optional(),
}).describe("A calendar heatmap — use to show a daily value over weeks and months, GitHub-contributions style; rows on the same day sum.");

export const DistributionHeatmap = z.object({
  type: z.literal("distribution.heatmap"),
  ...baseFields,
  dataset: z.string(),
  x: z.string().describe("column-category field (x axis)"),
  y: z.string().describe("row-category field (y axis)"),
  value: z.string().describe("numeric field mapped to each cell's color"),
  colors: z
    .array(z.string())
    .optional()
    .describe("gradient color stops for the scale, overriding the default"),
  format: ValueFormat.optional(),
}).describe("A matrix heatmap — use to show one value across two categorical dimensions (x × y), shaded by a continuous color scale.");

export const CorrelationScatter = z.object({
  type: z.literal("correlation.scatter"),
  ...baseFields,
  dataset: z.string(),
  x: z.string().describe("numeric field for the x axis"),
  y: z.string().describe("numeric field for the y axis"),
  series: z.string().optional().describe("field splitting points into one colored series per distinct value"),
  size: z.string().optional().describe("numeric field driving bubble radius; omit for fixed-size dots"),
  label: z.string().optional().describe("field naming each point, shown in the tooltip"),
  colors: z
    .array(z.string())
    .optional()
    .describe("CSS colors per series, overriding the default palette"),
  format: ValueFormat.optional().describe("formats the y value (axis + tooltip)"),
  xFormat: ValueFormat.optional().describe("formats the x value (axis + tooltip)"),
}).describe("A scatter or bubble plot of two numeric fields — use to explore correlation; split into series by a field and size points by a third.");

export const CategoryPie = z.object({
  type: z.literal("category.pie"),
  ...baseFields,
  dataset: z.string(),
  label: z.string().describe("category field naming each slice"),
  value: z.string().describe("numeric field sizing each slice"),
  donut: z.boolean().default(false).describe("render with an inner radius (a donut hole)"),
  colors: z
    .array(z.string())
    .optional()
    .describe("CSS colors per slice (in descending-value order), overriding the default palette"),
  format: ValueFormat.optional(),
}).describe("A pie or donut chart of part-to-whole composition — use for one series' share across a handful of categories; set donut for a hole.");

export const DetailSpec = z.object({
  field: z.string(),
  label: z.string().optional(),
  format: ValueFormat.optional(),
});
export type DetailSpec = z.infer<typeof DetailSpec>;

const Details = z
  .array(DetailSpec)
  .optional()
  .describe("fields hidden from the row, revealed by clicking it");

export const GroupBy = z.object({
  field: z.string().describe("column whose value partitions rows into groups"),
  titleField: z.string().optional().describe("column providing the section title (read from the group's first row; defaults to the group value)"),
  subtitleField: z.string().optional().describe("column shown next to the title, e.g. a date"),
});
export type GroupBy = z.infer<typeof GroupBy>;

const ColumnSpec = DetailSpec.extend({
  status: z
    .object({
      low: z.string().optional(),
      high: z.string().optional(),
      signal: z.string().optional().describe("field whose numeric sign drives the cell tone"),
    })
    .optional()
    .describe("fields holding range bounds, for in/out-of-range status cells"),
});

export const StatSpec = z.object({
  field: z.string(),
  label: z.string().optional().describe("short label rendered before the value, e.g. \"P\""),
  format: ValueFormat.optional(),
  unit: z.string().optional().describe("small unit suffix, e.g. \"g\""),
  color: z.string().optional().describe("CSS color for the label; defaults to a built-in palette"),
});
export type StatSpec = z.infer<typeof StatSpec>;

export const HighlightSpec = z.object({
  field: z.string(),
  format: ValueFormat.optional(),
  unit: z.string().optional().describe("small unit suffix, e.g. \"kcal\""),
});
export type HighlightSpec = z.infer<typeof HighlightSpec>;

export const FooterItemSpec = z.object({
  field: z.string(),
  label: z.string().optional(),
  format: ValueFormat.optional(),
  unit: z.string().optional(),
  pill: z.boolean().optional().describe("render the value as a badge/pill"),
});
export type FooterItemSpec = z.infer<typeof FooterItemSpec>;

const TableGridBase = z.object({
  type: z.literal("table.grid"),
  ...baseFields,
  dataset: z.string(),
  columns: z.array(ColumnSpec).optional(),
  details: Details,
  groupBy: GroupBy.optional(),
  pageSize: z.number().int().positive().default(25),
  expand: z
    .boolean()
    .default(true)
    .describe("offer the see-all / expand dialog; false renders every row inline instead"),
}).describe("A paginated table of raw rows — use when exact values matter; supports column formats, click-to-open details, and collapsible groups.");

const TimelineFeedBase = z.object({
  type: z.literal("timeline.feed"),
  ...baseFields,
  dataset: z.string(),
  ts: z.string().describe("timestamp field"),
  titleField: z.string(),
  detail: z.string().optional(),
  kind: z.string().optional(),
  details: Details,
  groupBy: GroupBy.optional(),
  highlight: HighlightSpec.optional().describe("right-aligned emphasized value in the row header"),
  stats: z.array(StatSpec).optional().describe("labeled inline stats rendered under the title"),
  footer: z
    .array(FooterItemSpec)
    .optional()
    .describe("small meta line below the row; the row timestamp always leads it. Setting any of highlight/stats/footer switches the row from a single line to the rich layout"),
  expand: z
    .boolean()
    .default(true)
    .describe("offer the see-all dialog; false renders every row inline instead"),
}).describe("A reverse-chronological feed of events — use for logs and activity; supports detail dialogs and collapsible groups, and a rich row layout (header value, inline stats, meta footer) when highlight/stats/footer are set.");

const RingSpec = z.object({
  value: z.string().describe("field holding the ring's current value"),
  max: z.union([z.string(), z.number()]).describe("goal: a field name or a fixed number"),
  label: z.string().optional(),
  color: z.string().optional().describe("CSS color; defaults to a built-in palette"),
  direction: z
    .enum(["atLeast", "atMost"])
    .default("atLeast")
    .describe("atLeast fills toward a goal; atMost is a budget to stay under"),
});

export const GaugeRings = z.object({
  type: z.literal("gauge.rings"),
  ...baseFields,
  dataset: z.string(),
  rings: z
    .array(RingSpec)
    .min(1)
    .max(4)
    .describe("concentric rings, outermost first; reads the last row (max 4 for legible geometry)"),
}).describe("Up to four concentric progress rings read off the last row — use for tracking several goals or budgets at once.");

const GoalSpec = z.object({
  value: z.string().describe("field holding the current value"),
  goal: z
    .object({
      min: z.union([z.string(), z.number()]).optional().describe("lower bound — column or number"),
      max: z.union([z.string(), z.number()]).optional().describe("upper bound — column or number"),
    })
    .describe("at least one bound; both = a target band"),
  label: z.string().optional(),
  unit: z.string().optional(),
  format: ValueFormat.optional(),
});

export const GaugeGoal = z.object({
  type: z.literal("gauge.goal"),
  ...baseFields,
  dataset: z.string(),
  goals: z
    .array(GoalSpec)
    .min(1)
    .max(6)
    .describe("one ring per goal, side by side in a row that wraps; each reads the last row (max 6 to stay legible)"),
  size: z
    .enum(["small", "medium", "large"])
    .default("medium")
    .describe("footprint shared by every ring: `small` packs several goals into a row, `large` emphasizes one or two"),
}).describe("One ring per goal comparing the last row's value to a goal or target band — use for numbers with a defined good range; within the band reads success-green, under amber, over danger-red. `size` sets the shared ring footprint so several share a row.");

const MeterSpec = z.object({
  value: z.string().describe("field holding the meter's current value"),
  max: z.union([z.string(), z.number()]).describe("capacity: a field name or a fixed number"),
  label: z.string().optional(),
  color: z.string().optional().describe("CSS color; defaults to a built-in palette"),
});

export const GaugeMeter = z.object({
  type: z.literal("gauge.meter"),
  ...baseFields,
  dataset: z.string(),
  meters: z
    .array(MeterSpec)
    .min(1)
    .describe("horizontal usage bars, top to bottom; reads the last row"),
}).describe("One or more horizontal usage meters read off the last row — use for quota- or capacity-style values.");

export const StatusGrid = z.object({
  type: z.literal("status.grid"),
  ...baseFields,
  dataset: z.string(),
  label: z.string().describe("field naming each entity (service, check, host)"),
  state: z.string().describe("field holding each entity's status value"),
  value: z.string().optional().describe("optional metric shown under the label"),
  format: ValueFormat.optional(),
  tones: z
    .record(z.string(), z.enum(["success", "warning", "danger", "neutral"]))
    .optional()
    .describe("map a state value to a tone; unmapped values fall back to a keyword convention (up/ok/healthy/online → success, warn/degraded/pending → warning, down/error/critical/fail → danger, else neutral)"),
}).describe("A responsive grid of state tiles — use for service/check health on ops & status-page dashboards; each tile's tone comes from its state value.");

export const SearchBox = z.object({
  type: z.literal("search.box"),
  ...baseFields,
  dataset: z.string(),
  fields: z.array(z.string()).min(1).describe("columns the query matches against"),
  titleField: z.string().describe("field each result shows"),
  detail: z.string().optional().describe("field shown as a secondary line under each result"),
  placeholder: z.string().optional(),
  limit: z.number().int().positive().default(10).describe("max visible results"),
}).describe("A search box over a dataset — typing matches rows case-insensitively across `fields`, results drop down as an autocomplete; selecting a result opens the row's details.");

export const NoteCard = z.object({
  type: z.literal("note.card"),
  ...baseFields,
  tone: z
    .enum(["info", "success", "warning", "danger"])
    .optional()
    .describe("renders the card as a colored callout with a matching icon; omit for plain prose"),
  markdown: z.string(),
}).describe("A static markdown card with no data binding — use for commentary, instructions, or context between islands; set `tone` to render it as an info/success/warning/danger callout.");

export const SourceDoc = z.object({
  type: z.literal("source.doc"),
  ...baseFields,
  file: z.string().optional(),
  href: z.string().optional(),
  kind: z.enum(["pdf", "markdown", "image", "link"]).default("link"),
  label: z
    .string()
    .optional()
    .describe("human-readable name shown on the card; defaults to the file name or the link's host"),
  description: z.string().optional().describe("a short caption shown under the document"),
}).describe("An embedded file or external link (pdf, markdown, image, link) — use to surface source documents alongside the data; renders as a document card with a type icon, name, and open affordance.");

export const ContentEditorGroup = z.object({
  id: z.string(),
  label: z.string().optional().describe("folder name shown in the sidebar; defaults to the id"),
  icon: z.string().optional().describe("Phosphor icon name for the folder (e.g. \"files\", \"folder\"); the renderer falls back to a folder icon"),
  match: z.array(z.string()).min(1).describe("globs (relative to `dir`) of files that belong in this virtual folder"),
}).describe("A virtual folder grouping scattered files in a content.editor `dir`.");
export type ContentEditorGroup = z.infer<typeof ContentEditorGroup>;

export const ContentEditor = z.object({
  type: z.literal("content.editor"),
  ...baseFields,
  file: z.string().optional().describe("path to a single document under data/ or docs/ — mutually exclusive with `dir`"),
  dir: z.string().optional().describe("path to a directory under data/ or docs/ whose files are browsable and editable — mutually exclusive with `file`"),
  include: z.array(z.string()).optional().describe("globs of files to surface when `dir` is set; defaults to markdown (**/*.md, **/*.markdown)"),
  csv: z.boolean().default(false).describe("also surface .csv files (an editable table — cells and row add/delete; read-only when `readOnly`) when `dir` is set"),
  readOnly: z.boolean().default(false).describe("disable editing/saving — a viewer only"),
  groups: z.array(ContentEditorGroup).optional().describe("virtual folders grouping scattered files; only meaningful with `dir`"),
}).describe("A full-page content workspace — browse and edit a directory of markdown files (and CSVs) Obsidian-style, with virtual folders and version history. Set exactly one of `file` (one doc) or `dir` (a tree). Binds no dataset and renders full-bleed.");
export type ContentEditor = z.infer<typeof ContentEditor>;

export const FormEntry = z.object({
  type: z.literal("form.entry"),
  ...baseFields,
  action: z.string().describe("name of a manifest `actions` entry this form writes to; the form's inputs are derived from that action's resolved row schema — types, enums, ranges, and defaults all come from the action"),
  fields: z.array(z.string()).optional().describe("the action's columns to render as inputs, in this order; omit to show every insertable column. Each must be a column of the action's dataset"),
  submitLabel: z.string().optional().describe("text on the submit button; defaults to \"Add\""),
}).describe("A data-entry form card bound to a manifest `action` — renders one typed input per action field, with a submit button in the bottom-right that inserts a row; the bound dataset's islands then refresh live. The human-facing mirror of the agent's runActions insert: it reuses the action's typing and so binds no dataset of its own.");
export type FormEntry = z.infer<typeof FormEntry>;

export const BoardKanban = z.object({
  type: z.literal("board.kanban"),
  ...baseFields,
  dataset: z.string(),
  key: z.string().describe("field uniquely identifying each card — used as the match key when moving a card via the bound update action"),
  column: z.string().describe("field whose value places each row into a board column (e.g. status, stage)"),
  titleField: z.string().describe("field shown as the card title"),
  columns: z
    .array(z.string())
    .optional()
    .describe("ordered column values to always show (including empty ones); omit to derive columns from distinct values in the data, in first-seen order. Values present in the data but missing here still appear after the listed ones so nothing is hidden"),
  details: z
    .array(z.string())
    .optional()
    .describe("optional extra fields shown on each card under the title; each must be a column of the dataset"),
  action: z
    .string()
    .optional()
    .describe("name of a manifest `actions` entry with mode `update` that persists a column move (match on `key`, set `column`); omit or set `readOnly` to disable moves"),
  readOnly: z
    .boolean()
    .default(false)
    .describe("disable drag/keyboard moves — a viewer only; default false when `action` is set"),
}).describe("A full-bleed kanban board grouping rows into columns by a status/stage field — use for work queues, incidents, or pipeline stages. Pick this over `table.grid` / `status.grid` when cards should move between columns, and over `form.entry` when the interaction is reassigning an existing row rather than inserting one. Moving a card POSTs match+set through the bound update action; without `action` or with `readOnly`, the board is view-only.");
export type BoardKanban = z.infer<typeof BoardKanban>;

/**
 * The set of islands a drilldown may embed: every built-in except the two that
 * carry drilldowns themselves (those use their *base* shape here so a drilldown
 * island can't nest another drilldown — intentional, like layout.row not
 * nesting). Discriminated on `type` so the union stays `$ref`-free in JSON Schema.
 */
const DrilldownIsland = z.discriminatedUnion("type", [
  MetricKpi,
  MetricScorecard,
  TimeseriesLine,
  CategoryBar,
  CategoryCombo,
  WaterfallBars,
  DivergenceBars,
  BreakdownTreemap,
  CategoryPie,
  CorrelationScatter,
  DistributionHeatmap,
  ActivityCalendar,
  FunnelSteps,
  RankList,
  CompareRadar,
  MapChoropleth,
  TableGridBase,
  TimelineFeedBase,
  GaugeRings,
  GaugeGoal,
  GaugeMeter,
  StatusGrid,
  SearchBox,
  NoteCard,
  SourceDoc,
]);

export const Drilldown = z.object({
  island: DrilldownIsland,
  match: z.record(z.string(), z.string()).describe("drilldown-dataset column → clicked-row field whose value filters the embedded island's rows"),
}).describe("An island embedded in the row-details dialog, its rows filtered by matching drilldown-dataset columns to the clicked row's field values");
export type Drilldown = z.infer<typeof Drilldown>;

export const TableGrid = TableGridBase.extend({
  drilldown: Drilldown.optional().describe("an embedded island shown in a clicked row's details dialog, filtered to that row"),
});

export const TimelineFeed = TimelineFeedBase.extend({
  drilldown: Drilldown.optional().describe("an embedded island shown in a clicked row's details dialog, filtered to that row"),
});

/** The closed registry of built-in island types. */
export const BUILTIN_ISLAND_SCHEMAS = {
  "metric.kpi": MetricKpi,
  "metric.scorecard": MetricScorecard,
  "timeseries.line": TimeseriesLine,
  "category.bar": CategoryBar,
  "category.combo": CategoryCombo,
  "waterfall.bars": WaterfallBars,
  "divergence.bars": DivergenceBars,
  "breakdown.treemap": BreakdownTreemap,
  "distribution.heatmap": DistributionHeatmap,
  "activity.calendar": ActivityCalendar,
  "funnel.steps": FunnelSteps,
  "rank.list": RankList,
  "compare.radar": CompareRadar,
  "map.choropleth": MapChoropleth,
  "correlation.scatter": CorrelationScatter,
  "category.pie": CategoryPie,
  "table.grid": TableGrid,
  "timeline.feed": TimelineFeed,
  "gauge.rings": GaugeRings,
  "gauge.goal": GaugeGoal,
  "gauge.meter": GaugeMeter,
  "status.grid": StatusGrid,
  "search.box": SearchBox,
  "note.card": NoteCard,
  "source.doc": SourceDoc,
  "content.editor": ContentEditor,
  "form.entry": FormEntry,
  "board.kanban": BoardKanban,
} as const;

export type IslandType = keyof typeof BUILTIN_ISLAND_SCHEMAS;
export const BUILTIN_ISLAND_TYPES = Object.keys(BUILTIN_ISLAND_SCHEMAS) as IslandType[];

/**
 * The smallest grid span at which each island stays legible. An explicit `span`
 * below this is a named validation error; the runtime also floors spans
 * responsively so a tile never renders below its minimum usable width.
 */
export const ISLAND_MIN_SPAN: Record<IslandType, number> = {
  "metric.kpi": 2,
  "metric.scorecard": 3,
  "source.doc": 2,
  "note.card": 3,
  "content.editor": 6,
  "form.entry": 3,
  "board.kanban": 6,
  "gauge.rings": 4,
  "gauge.goal": 2,
  "gauge.meter": 3,
  "status.grid": 4,
  "search.box": 3,
  "timeseries.line": 4,
  "category.bar": 4,
  "category.combo": 4,
  "waterfall.bars": 4,
  "divergence.bars": 4,
  "timeline.feed": 4,
  "breakdown.treemap": 4,
  "distribution.heatmap": 4,
  "activity.calendar": 6,
  "funnel.steps": 3,
  "rank.list": 3,
  "compare.radar": 4,
  "map.choropleth": 5,
  "correlation.scatter": 4,
  "category.pie": 3,
  "table.grid": 5,
};

/**
 * The largest grid span at which each island still looks intentional. Fixed-aspect
 * and single-value islands — a KPI, a funnel, a gauge, a pie — are capped well below
 * full width because past their natural size they only stretch into dead space;
 * data-dense islands (tables, time-series, calendars, feeds) may run the full 12.
 * An explicit `span` above this is a named validation error — the mirror of
 * `ISLAND_MIN_SPAN`, so a tile can never render too wide *or* too narrow to read.
 */
export const ISLAND_MAX_SPAN: Record<IslandType, number> = {
  "metric.kpi": 6,
  "metric.scorecard": 12,
  "source.doc": 12,
  "note.card": 12,
  "content.editor": 12,
  "form.entry": 8,
  "board.kanban": 12,
  "gauge.rings": 8,
  "gauge.goal": 8,
  "gauge.meter": 8,
  "status.grid": 12,
  "search.box": 12,
  "timeseries.line": 12,
  "category.bar": 12,
  "category.combo": 12,
  "waterfall.bars": 12,
  "divergence.bars": 12,
  "timeline.feed": 12,
  "breakdown.treemap": 12,
  "distribution.heatmap": 12,
  "activity.calendar": 12,
  "funnel.steps": 6,
  "rank.list": 12,
  "compare.radar": 8,
  "map.choropleth": 12,
  "correlation.scatter": 12,
  "category.pie": 8,
  "table.grid": 12,
};

/**
 * The span an island renders at when none is set — its natural, balanced width on
 * the 12-column grid. Also the *recommended* size surfaced to agents during schema
 * discovery: it always sits within `[ISLAND_MIN_SPAN, ISLAND_MAX_SPAN]`, and pushing
 * a compact island past it is a layout *warning* (advisory), not an error — the soft
 * tier between the two hard bounds.
 */
export const ISLAND_DEFAULT_SPAN: Record<IslandType, number> = {
  "metric.kpi": 4,
  "metric.scorecard": 6,
  "source.doc": 4,
  "note.card": 6,
  "content.editor": 12,
  "form.entry": 5,
  "board.kanban": 12,
  "gauge.rings": 5,
  "gauge.goal": 5,
  "gauge.meter": 4,
  "status.grid": 8,
  "search.box": 6,
  "timeseries.line": 6,
  "category.bar": 6,
  "category.combo": 8,
  "waterfall.bars": 8,
  "divergence.bars": 6,
  "timeline.feed": 7,
  "breakdown.treemap": 6,
  "distribution.heatmap": 8,
  "activity.calendar": 12,
  "funnel.steps": 4,
  "rank.list": 6,
  "compare.radar": 6,
  "map.choropleth": 8,
  "correlation.scatter": 6,
  "category.pie": 4,
  "table.grid": 8,
};

export const BuiltinIsland = z.discriminatedUnion("type", [
  MetricKpi,
  MetricScorecard,
  TimeseriesLine,
  CategoryBar,
  CategoryCombo,
  WaterfallBars,
  DivergenceBars,
  BreakdownTreemap,
  CategoryPie,
  CorrelationScatter,
  DistributionHeatmap,
  ActivityCalendar,
  FunnelSteps,
  RankList,
  CompareRadar,
  MapChoropleth,
  TableGrid,
  TimelineFeed,
  GaugeRings,
  GaugeGoal,
  GaugeMeter,
  StatusGrid,
  SearchBox,
  NoteCard,
  SourceDoc,
  ContentEditor,
  FormEntry,
  BoardKanban,
]);
export type BuiltinIsland = z.infer<typeof BuiltinIsland>;

export const LayoutRow = z.object({
  type: z.literal("layout.row"),
  id: z.string().optional(),
  islands: z.array(BuiltinIsland).min(1),
}).describe("A full-width structural row holding other islands — use to force its children onto their own grid row.");
export type LayoutRow = z.infer<typeof LayoutRow>;

export const IslandEntry = z.union([BuiltinIsland, LayoutRow]);
export type IslandEntry = z.infer<typeof IslandEntry>;

// --- Manifest -------------------------------------------------------------------

export const DatasetSpec = z.object({
  source: z.string().optional().describe("path to a CSV / JSON / Parquet / SQLite file"),
  table: z.string().optional().describe("table within a .sqlite/.db source — required for sqlite, invalid elsewhere"),
  sql: z.string().optional().describe("path to a DuckDB SQL transform"),
  description: z.string().optional(),
});
export type DatasetSpec = z.infer<typeof DatasetSpec>;

export const SQLITE_SOURCE_EXTENSIONS = [".sqlite", ".db"];

/** A SQLite database source — read through DuckDB's sqlite extension, and written (insert/replace) through it too. */
export function isSqliteSource(source: string): boolean {
  return SQLITE_SOURCE_EXTENSIONS.includes(source.slice(source.lastIndexOf(".")).toLowerCase());
}

/** Curated Phosphor icon names a page may use in the sidebar. */
export const PAGE_ICONS = [
  "house",
  "chart-line",
  "chart-bar",
  "wallet",
  "coins",
  "heart",
  "pulse",
  "table",
  "files",
  "folder",
  "calendar",
  "list-bullets",
  "gear",
  "flask",
] as const;
export const PageIcon = z.enum(PAGE_ICONS);
export type PageIcon = z.infer<typeof PageIcon>;

export const Group = z.object({
  id: z.string(),
  title: z.string().optional(),
  islands: z.array(IslandEntry),
});
export type Group = z.infer<typeof Group>;

/**
 * A page-level shared filter: a `daterange` over a date column, or a `select`
 * narrowing on a categorical column. `bind` maps each affected dataset to the
 * column the filter is applied to. Islands on the page whose `dataset` appears
 * in `bind` re-query when the filter changes; the rest ignore it. The explicit
 * dataset→column map keeps every binding validated against the live data, like
 * island bindings.
 */
const DateRangeFilter = z.object({
  id: z.string(),
  type: z.literal("daterange"),
  label: z.string().optional(),
  bind: z.record(z.string(), z.string()).describe("dataset → date column the range applies to"),
  default: z
    .enum(["today", "last-7-days", "last-30-days", "last-90-days", "this-month", "last-month"])
    .optional()
    .describe("initial period applied when the URL sets no range; omitted means all-time"),
});

const SelectFilter = z.object({
  id: z.string(),
  type: z.literal("select"),
  label: z.string().optional(),
  bind: z.record(z.string(), z.string()).describe("dataset → categorical column the selection narrows"),
  multiple: z.boolean().default(false).describe("allow selecting multiple values (an IN match); default is single (=)"),
  options: z.array(z.string()).optional().describe("explicit choices; when omitted, the bound column's live distinct values are used"),
});

export const PageFilter = z.discriminatedUnion("type", [DateRangeFilter, SelectFilter]);
export type PageFilter = z.infer<typeof PageFilter>;

/**
 * A page holds either flat `islands` or tabbed `groups` — exactly one of the
 * two. The XOR is structural-only here (both optional) so the emitted JSON
 * Schema stays lossless; `validateManifest` enforces it.
 */
export const Page = z.object({
  id: z.string(),
  title: z.string().optional(),
  icon: PageIcon.optional(),
  layout: z.enum(["grid"]).default("grid"),
  filters: z.array(PageFilter).optional(),
  islands: z.array(IslandEntry).optional(),
  groups: z.array(Group).optional(),
});
export type Page = z.infer<typeof Page>;

export interface PageIsland {
  island: BuiltinIsland;
  /** flat index, running across groups in declared order — the `IslandError.index` space */
  index: number;
  groupId?: string;
  /** set on leaves declared inside a `layout.row` — the key consecutive leaves share so the renderer can group them into one full-width row */
  rowKey?: string;
}

/**
 * Normalize a page to its flat island list. The single source of island
 * indexing — compiler contract checks, runtime rendering, and SSE error keys
 * all walk this so they can never drift. `layout.row` entries are transparent
 * to indexing: a row carries no index, its leaf children take sequential flat
 * indices and share the row's `rowKey`.
 */
export function flattenPageIslands(page: Page): PageIsland[] {
  const flat: PageIsland[] = [];
  let rowCount = 0;

  const flattenIslands = (islands: IslandEntry[], groupId?: string): void => {
    for (const entry of islands) {
      if (entry.type === "layout.row") {
        const rowKey = entry.id ?? `row-${rowCount++}`;
        for (const child of entry.islands) {
          flat.push({ island: child, index: flat.length, groupId, rowKey });
        }
        continue;
      }
      flat.push({ island: entry, index: flat.length, groupId });
    }
  };

  if (page.groups) {
    for (const group of page.groups) flattenIslands(group.islands, group.id);
    return flat;
  }
  flattenIslands(page.islands ?? []);
  return flat;
}

// --- Actions: declared, typed data writes ----------------------------------------

/** Narrows or annotates one column of an action's derived row schema. */
export const FieldSpec = z.object({
  type: z.enum(["string", "number", "boolean", "date"]).optional(),
  enum: z.array(z.string()).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  default: z.union([z.string(), z.number(), z.boolean()]).optional(),
  description: z.string().optional(),
});
export type FieldSpec = z.infer<typeof FieldSpec>;

/**
 * A manifest-declared write into a `source` dataset (never `sql` — derived
 * datasets aren't writable). Four modes:
 *   - insert  — append rows (CSV/JSON(L)) or INSERT for SQLite
 *   - replace — overwrite all rows in the dataset
 *   - delete  — drop rows matching an equality predicate supplied at call time
 *   - update  — patch rows matching an equality predicate supplied at call time
 * The match predicate and new values for delete/update are supplied at call
 * time via the MCP `runActions` API, not declared here. The row schema is
 * derived from the live data; `fields` only narrows it.
 */
export const ActionSpec = z.object({
  dataset: z.string(),
  mode: z.enum(["insert", "replace", "delete", "update"]).default("insert"),
  description: z.string().optional(),
  fields: z.record(z.string(), FieldSpec).optional(),
});
export type ActionSpec = z.infer<typeof ActionSpec>;

/** Flat-file source formats a write can append rows to. */
const WRITABLE_FILE_EXTENSIONS = [".csv", ".json", ".ndjson", ".jsonl"];

/**
 * Every source format a write (action or connector) can target: a flat file it
 * appends to, or a SQLite table it inserts into. Derived `sql` views and
 * read-only formats (parquet, markdown) are excluded — they have no row sink.
 */
function isWritableSource(source: string): boolean {
  const ext = source.slice(source.lastIndexOf(".")).toLowerCase();
  return WRITABLE_FILE_EXTENSIONS.includes(ext) || SQLITE_SOURCE_EXTENSIONS.includes(ext);
}

/** The writable formats, for "not writable" error messages. */
const WRITABLE_SOURCE_EXTENSIONS = [...WRITABLE_FILE_EXTENSIONS, ...SQLITE_SOURCE_EXTENSIONS];

// --- Connectors: vendored integrations that sync provider data into datasets -----

/**
 * A manifest-declared connector instance. The integration code lives in the
 * user project at `<module>/index.ts` (dir name = connector name); each value in
 * `datasets` maps a connector output to a writable `source` dataset the sync
 * appends/replaces into. `config` is validated against the connector's own zod
 * schema at load time, not here.
 */
export const ConnectorSpec = z.object({
  module: z.string().describe("connector directory relative to project root, e.g. connectors/whoop"),
  datasets: z.record(z.string(), z.string()).describe("connector output name → manifest dataset name"),
  schedule: z.string().optional().describe("sync interval, overrides connector default; '<n>m|h|d' or ms-style"),
  config: z.record(z.string(), z.unknown()).optional().describe("free-form, validated against the connector's config schema"),
  description: z.string().optional(),
});
export type ConnectorSpec = z.infer<typeof ConnectorSpec>;

// --- Queries: declared, typed, read-only reads -----------------------------------

/** One typed query parameter. Bound into the generated SQL as a value (never interpolated) and referenced from a `where` filter by name. */
export const QueryParam = z.object({
  type: z.enum(["string", "number", "boolean", "date"]).optional(),
  required: z.boolean().optional().describe("default true; set false to make the param optional — its filter is dropped when the value is omitted"),
  enum: z.array(z.string()).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  default: z.union([z.string(), z.number(), z.boolean()]).optional(),
  description: z.string().optional(),
});
export type QueryParam = z.infer<typeof QueryParam>;

/** Comparison operators a `where` filter supports. `sameDay` truncates a timestamp field to its date before comparing; `contains` is a case-insensitive substring match; `in` takes a literal `value` array. */
export const QUERY_OPS = ["eq", "ne", "lt", "lte", "gt", "gte", "contains", "sameDay", "in"] as const;
export type QueryOp = (typeof QUERY_OPS)[number];

/** Aggregate functions a `select` item may apply to its field. */
export const QUERY_AGGREGATES = ["sum", "avg", "count", "min", "max"] as const;
export type QueryAggregate = (typeof QUERY_AGGREGATES)[number];

/**
 * One AND-ed filter. Compares `field` against exactly one of a declared `param`
 * (by name) or a literal `value`. A filter whose `param` is omitted at call time
 * is dropped — so an optional param naturally means "no narrowing on this field".
 */
export const QueryFilter = z.object({
  field: z.string(),
  op: z.enum(QUERY_OPS).optional().describe("comparison operator; defaults to eq"),
  param: z.string().optional().describe("name of a declared parameter to compare against"),
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.union([z.string(), z.number()]))]).optional().describe("a literal to compare against (an array for op: in)"),
});
export type QueryFilter = z.infer<typeof QueryFilter>;

/** One projected column: a bare field, optionally aggregated (`fn`) and/or renamed (`as`). `field: "*"` is only valid with `fn: "count"`. */
export const QueryColumn = z.object({
  field: z.string(),
  fn: z.enum(QUERY_AGGREGATES).optional(),
  as: z.string().optional(),
});
export type QueryColumn = z.infer<typeof QueryColumn>;

/** One sort key. */
export const QueryOrder = z.object({
  field: z.string(),
  dir: z.enum(["asc", "desc"]).optional().describe("defaults to asc"),
});
export type QueryOrder = z.infer<typeof QueryOrder>;

/**
 * A relevance-ranked full-text search over text columns. Tokenizes both the
 * columns and the query (porter stemmer + english stopwords by default), so a
 * multi-word term matches rows sharing ANY token, ranked by BM25 — "greek
 * yogurt" returns "Greek Yogurt" above "Olympus Yogurt". Compiles to DuckDB's
 * FTS extension. Distinct from a `where` `contains` filter, which is a
 * whole-phrase substring match, unranked. The term is bound as a string param.
 */
export const QuerySearch = z.object({
  fields: z.array(z.string()).min(1).describe("text columns to index + search across; each must be a real column of the query's dataset"),
  param: z.string().describe("name of a declared string `param` holding the search term"),
  stemmer: z.enum(["porter", "none"]).default("porter").describe("token stemmer: 'porter' folds plurals/tenses, 'none' matches exact tokens"),
  stopwords: z.enum(["english", "none"]).default("english").describe("drop common words from index + query; 'none' keeps them"),
  scoreField: z.string().optional().describe("name a column to expose the BM25 relevance score under; omit to keep score internal (ordering only)"),
});
export type QuerySearch = z.infer<typeof QuerySearch>;

/**
 * A manifest-declared, read-only query: an opinionated, declarative SELECT over
 * one dataset (a source or a `sql` transform), translated to parameterized DuckDB
 * SQL by the compiler. The read mirror of an action — discovered with
 * listQueries, run with runQuery. `where` filters bind typed `params`; an
 * omitted optional param drops its filter. There are no joins — heavy shaping
 * belongs in a `sql` transform the query reads from. Declarative (not raw SQL) so
 * an agent can author a query through the same manifest write path it uses for
 * islands, and every `field` is checked against the live data like an island binding.
 */
export const QuerySpec = z.object({
  dataset: z.string().describe("the dataset or sql transform to read from"),
  description: z.string().optional(),
  params: z.record(z.string(), QueryParam).optional(),
  select: z.array(z.union([z.string(), QueryColumn])).optional().describe("projected columns; omit for all columns"),
  where: z.array(QueryFilter).optional(),
  groupBy: z.array(z.string()).optional(),
  orderBy: z.array(QueryOrder).optional(),
  limit: z.number().int().positive().optional(),
  search: QuerySearch.optional().describe("a full-text, relevance-ranked search over text columns; declaring this makes the query an FTS query"),
});
export type QuerySpec = z.infer<typeof QuerySpec>;

export const Manifest = z.object({
  version: z.literal(1),
  title: z.string(),
  icon: PageIcon.optional().describe("the app's tile icon in the workspace app rail"),
  datasets: z.record(z.string(), DatasetSpec),
  pages: z.array(Page),
  actions: z.record(z.string(), ActionSpec).optional(),
  connectors: z.record(z.string(), ConnectorSpec).optional(),
  queries: z.record(z.string(), QuerySpec).optional(),
});
export type Manifest = z.infer<typeof Manifest>;

// --- JSON Schema emission (for editors + agent grounding) -----------------------

/** JSON Schema for a single island type. Agents use this to ground edits. */
export function jsonSchemaFor(type: IslandType): unknown {
  return z.toJSONSchema(BUILTIN_ISLAND_SCHEMAS[type]);
}

/** JSON Schema for the whole manifest. */
export function manifestJsonSchema(): unknown {
  return z.toJSONSchema(Manifest);
}

// --- Validation (fail loudly, name the island) ----------------------------------

export interface IslandError {
  page: string;
  index: number;
  type: string;
  message: string;
  /** the offending config path within the island, e.g. "y" or "options.goalField" */
  field?: string;
}

export interface ValidationResult {
  ok: boolean;
  manifest?: Manifest;
  /** structural / island errors, each naming exactly where it failed */
  errors: IslandError[];
  /** non-builtin island types — valid as custom islands, surfaced as info */
  custom: { page: string; index: number; type: string }[];
}

/** Copyable correct-shape examples for the nested structures agents most often guess wrong.
 *  Appended to a validation error so the fix is one step, not guess→fail→retry. Failure-path only. */
function shapeExample(kind: "drilldown" | "goals" | "content.editor" | "select-filter"): string {
  switch (kind) {
    case "drilldown":
      return ` — drilldown shape: { "island": <a full island config>, "match": { "<embedded-dataset-col>": "<clicked-row-field>" } }. Example: {"island":{"type":"table.grid","dataset":"line_items","columns":["sku","qty"]},"match":{"order_id":"id"}}`;
    case "goals":
      return ` — each goal: { "value": "<field>", "goal": { "min"?: <num|col>, "max"?: <num|col> }, "label"?, "unit"? } (at least one of min/max). Example: {"value":"protein_g","goal":{"min":120},"label":"Protein","unit":"g"}`;
    case "content.editor":
      return ` — set exactly one of file or dir. Single file: {"type":"content.editor","file":"docs/runbook.md"}. Directory: {"type":"content.editor","dir":"docs","groups":[{"id":"guides","match":["guides/**"]}]}`;
    case "select-filter":
      return ` — select filter shape: { "id": "...", "type": "select", "bind": { "<dataset>": "<categorical-column>" }, "multiple"?: false }. Example: {"id":"region","type":"select","bind":{"sales":"region"},"multiple":false}`;
  }
}

/** Maps a failing island type + Zod issue path to its copyable shape example, "" when none applies. */
function exampleForIssue(type: string, path: string): string {
  if ((type === "table.grid" || type === "timeline.feed") && path.startsWith("drilldown")) return shapeExample("drilldown");
  if (type === "gauge.goal" && path.startsWith("goals")) return shapeExample("goals");
  if (type === "content.editor" && /^(file|dir|groups|include|csv)/.test(path)) return shapeExample("content.editor");
  return "";
}

/**
 * Validate a manifest. Built-in islands are validated strictly against their
 * schema; unknown types are accepted as *custom* islands (the typed extension
 * point) and reported as info rather than failing the build. Every error names
 * the page, index, and type so failure is loud and specific.
 */
export function validateManifest(input: unknown): ValidationResult {
  const errors: IslandError[] = [];
  const custom: ValidationResult["custom"] = [];

  if (typeof input !== "object" || input === null) {
    return { ok: false, errors: [{ page: "-", index: -1, type: "-", message: "manifest is not an object" }], custom };
  }

  const root = input as Record<string, unknown>;
  if (root.version !== 1) {
    errors.push({ page: "-", index: -1, type: "-", message: `unsupported manifest version: ${String(root.version)} (expected 1)` });
  }
  if (typeof root.title !== "string") {
    errors.push({ page: "-", index: -1, type: "-", message: "manifest.title must be a string" });
  }
  let appIcon: PageIcon | undefined;
  if (root.icon !== undefined) {
    const r = PageIcon.safeParse(root.icon);
    if (r.success) appIcon = r.data;
    else errors.push({ page: "-", index: -1, type: "-", message: `icon: must be one of ${PAGE_ICONS.join(", ")}` });
  }

  // datasets
  const datasets = (root.datasets ?? {}) as Record<string, unknown>;
  for (const [name, spec] of Object.entries(datasets)) {
    const r = DatasetSpec.safeParse(spec);
    if (!r.success) {
      errors.push({ page: "-", index: -1, type: "-", message: `datasets.${name}: ${r.error.issues[0]?.message ?? "invalid"}` });
    } else if (!r.data.source && !r.data.sql) {
      errors.push({ page: "-", index: -1, type: "-", message: `datasets.${name}: needs a 'source' file or a 'sql' transform` });
    } else if (r.data.source && isSqliteSource(r.data.source) && !r.data.table) {
      errors.push({ page: "-", index: -1, type: "-", message: `datasets.${name}: a sqlite source needs a 'table'` });
    } else if (r.data.table && (!r.data.source || !isSqliteSource(r.data.source))) {
      errors.push({ page: "-", index: -1, type: "-", message: `datasets.${name}: 'table' only applies to a .sqlite/.db source` });
    }
  }

  // actions
  const rootError = (message: string) => errors.push({ page: "-", index: -1, type: "-", message });
  const actions = root.actions === undefined ? undefined : (root.actions as Record<string, unknown>);
  const normalizedActions: Record<string, ActionSpec> = {};
  for (const [name, spec] of Object.entries(actions ?? {})) {
    const r = ActionSpec.safeParse(spec);
    if (!r.success) {
      rootError(`actions.${name}: ${r.error.issues[0]?.message ?? "invalid"}`);
      continue;
    }
    const target = (datasets as Record<string, DatasetSpec | undefined>)[r.data.dataset];
    if (!target) {
      rootError(`actions.${name}: unknown dataset '${r.data.dataset}'`);
      continue;
    }
    if (target.sql) {
      rootError(`actions.${name}: dataset '${r.data.dataset}' is a sql transform — derived datasets are never writable`);
      continue;
    }
    const source = target.source ?? "";
    if (!isWritableSource(source)) {
      rootError(`actions.${name}: source '${source}' is not writable — write supports ${WRITABLE_SOURCE_EXTENSIONS.join(", ")}`);
      continue;
    }
    normalizedActions[name] = r.data;
  }

  // connectors
  const connectors = root.connectors === undefined ? undefined : (root.connectors as Record<string, unknown>);
  for (const [name, spec] of Object.entries(connectors ?? {})) {
    const r = ConnectorSpec.safeParse(spec);
    if (!r.success) {
      rootError(`connectors.${name}: ${r.error.issues[0]?.message ?? "invalid"}`);
      continue;
    }
    for (const [output, datasetName] of Object.entries(r.data.datasets)) {
      const target = (datasets as Record<string, DatasetSpec | undefined>)[datasetName];
      if (!target) {
        rootError(`connectors.${name}: output '${output}' targets unknown dataset '${datasetName}'`);
        continue;
      }
      if (target.sql) {
        rootError(`connectors.${name}: output '${output}' targets dataset '${datasetName}', a sql transform — derived datasets are never writable`);
        continue;
      }
      const source = target.source ?? "";
      if (!isWritableSource(source)) {
        rootError(`connectors.${name}: output '${output}' targets source '${source}', not writable — supports ${WRITABLE_SOURCE_EXTENSIONS.join(", ")}`);
      }
    }
  }

  // queries
  const queries = root.queries === undefined ? undefined : (root.queries as Record<string, unknown>);
  const normalizedQueries: Record<string, QuerySpec> = {};
  for (const [name, spec] of Object.entries(queries ?? {})) {
    const r = QuerySpec.safeParse(spec);
    if (!r.success) {
      rootError(`queries.${name}: ${r.error.issues[0]?.message ?? "invalid"}`);
      continue;
    }
    normalizedQueries[name] = r.data;
    const declaredParams = r.data.params ?? {};
    r.data.where?.forEach((filter, i) => {
      const hasParam = filter.param !== undefined;
      const hasValue = filter.value !== undefined;
      if (hasParam === hasValue) rootError(`queries.${name}: where[${i}] needs exactly one of 'param' or 'value'`);
      if (filter.op === "in" && hasValue && !Array.isArray(filter.value)) rootError(`queries.${name}: where[${i}] op 'in' needs an array 'value'`);
      if (hasParam && !(filter.param! in declaredParams)) rootError(`queries.${name}: where[${i}] references undeclared param '${filter.param}'`);
    });
    const search = r.data.search;
    if (search) {
      const declared = declaredParams[search.param];
      if (!declared) rootError(`queries.${name}: search.param '${search.param}' is not a declared param`);
      else if (declared.type && declared.type !== "string") rootError(`queries.${name}: search.param '${search.param}' must be a string param`);
      if (search.scoreField) {
        const aliases = new Set((r.data.select ?? []).map((c) => (typeof c === "string" ? c : c.as)).filter((a): a is string => a !== undefined));
        if (aliases.has(search.scoreField)) rootError(`queries.${name}: search.scoreField '${search.scoreField}' collides with a select alias`);
      }
      const target = (datasets as Record<string, DatasetSpec | undefined>)[r.data.dataset];
      if (target?.sql) rootError(`queries.${name}: search requires a source dataset; '${r.data.dataset}' is a sql transform`);
      if (r.data.groupBy && r.data.groupBy.length > 0) rootError(`queries.${name}: search cannot be combined with groupBy`);
    }
  }

  const pages = Array.isArray(root.pages) ? (root.pages as Record<string, unknown>[]) : [];
  if (!Array.isArray(root.pages)) {
    errors.push({ page: "-", index: -1, type: "-", message: "manifest.pages must be an array" });
  }

  // Rebuild a normalized manifest as we validate: builtin islands get parsed
  // (defaults applied), custom islands pass through untouched. Island indices
  // run flat across a page's groups so errors share one index space.
  const validateIslands = (
    pageId: string,
    islands: Record<string, unknown>[],
    counter: { index: number },
  ): unknown[] => {
    const normalized: unknown[] = [];
    for (const island of islands) {
      const type = typeof island.type === "string" ? island.type : "(missing type)";

      if (type === "layout.row") {
        const rowId = typeof island.id === "string" ? island.id : undefined;
        const label = `layout.row${rowId ? ` id="${rowId}"` : ""}`;
        const children = island.islands;
        if (!Array.isArray(children) || children.length === 0) {
          errors.push({ page: pageId, index: -1, type: "layout.row", message: `${label}: needs at least one island` });
          normalized.push(island);
          continue;
        }
        const hasNested = (children as Record<string, unknown>[]).some((c) => c.type === "layout.row");
        if (hasNested) {
          errors.push({ page: pageId, index: -1, type: "layout.row", message: `${label}: cannot nest layout.row` });
          normalized.push(island);
          continue;
        }
        const normalizedChildren = validateIslands(pageId, children as Record<string, unknown>[], counter);
        normalized.push({ ...island, islands: normalizedChildren });
        continue;
      }

      const index = counter.index++;
      if (!(type in BUILTIN_ISLAND_SCHEMAS)) {
        custom.push({ page: pageId, index, type });
        normalized.push(island);
        continue;
      }
      const schema = BUILTIN_ISLAND_SCHEMAS[type as IslandType];
      const result = schema.safeParse(island);
      if (!result.success) {
        for (const issue of result.error.issues) {
          const path = issue.path.join(".");
          const base = path ? `${path}: ${issue.message}` : issue.message;
          errors.push({
            page: pageId,
            index,
            type,
            message: base + exampleForIssue(type, path),
            field: path || undefined,
          });
        }
        continue;
      }
      const minSpan = ISLAND_MIN_SPAN[type as IslandType];
      const maxSpan = ISLAND_MAX_SPAN[type as IslandType];
      const span = (result.data as { span?: number }).span;
      if (typeof span === "number" && span < minSpan) {
        errors.push({
          page: pageId,
          index,
          type,
          message: `span ${span} is below the minimum ${minSpan} for ${type}`,
          field: "span",
        });
      }
      if (typeof span === "number" && span > maxSpan) {
        errors.push({
          page: pageId,
          index,
          type,
          message:
            maxSpan < 12
              ? `span ${span} exceeds the maximum ${maxSpan} for ${type} — it only stretches into empty space past that width`
              : `span ${span} exceeds the maximum ${maxSpan} for ${type}`,
          field: "span",
        });
      }
      if (type === "gauge.goal") {
        const goals = (result.data as { goals?: Array<{ goal?: { min?: unknown; max?: unknown } }> }).goals ?? [];
        goals.forEach((entry, goalIndex) => {
          const goal = entry.goal;
          if (!goal || (goal.min === undefined && goal.max === undefined)) {
            errors.push({
              page: pageId,
              index,
              type,
              message: `goals[${goalIndex}] needs at least one of min or max` + shapeExample("goals"),
              field: `goals.${goalIndex}.goal`,
            });
          }
        });
      }
      if (type === "content.editor") {
        const cfg = result.data as { file?: string; dir?: string; csv?: boolean; include?: unknown; groups?: unknown };
        const hasFile = typeof cfg.file === "string" && cfg.file.length > 0;
        const hasDir = typeof cfg.dir === "string" && cfg.dir.length > 0;
        if (hasFile === hasDir) {
          errors.push({
            page: pageId,
            index,
            type,
            message:
              (hasFile ? "content.editor takes either 'file' or 'dir', not both" : "content.editor needs a 'file' or a 'dir'") +
              shapeExample("content.editor"),
            field: hasFile ? undefined : "dir",
          });
        } else if (hasFile && (Array.isArray(cfg.groups) || Array.isArray(cfg.include) || cfg.csv === true)) {
          errors.push({
            page: pageId,
            index,
            type,
            message: "content.editor 'groups', 'include', and 'csv' only apply when 'dir' is set" + shapeExample("content.editor"),
            field: "groups",
          });
        }
      }
      const drilldown = (result.data as { drilldown?: { match?: Record<string, string> } }).drilldown;
      if (drilldown && Object.keys(drilldown.match ?? {}).length === 0) {
        errors.push({
          page: pageId,
          index,
          type,
          message: "drilldown needs at least one match column" + shapeExample("drilldown"),
          field: "drilldown.match",
        });
      }
      normalized.push(result.data);
    }
    return normalized;
  };

  const normalizedPages: Page[] = [];
  const seenPageIds = new Set<string>();
  for (const page of pages) {
    const pageId = typeof page.id === "string" ? page.id : "(unnamed page)";
    const pageError = (message: string) => errors.push({ page: pageId, index: -1, type: "-", message });

    if (seenPageIds.has(pageId)) pageError(`duplicate page id '${pageId}'`);
    seenPageIds.add(pageId);

    let icon: PageIcon | undefined;
    if (page.icon !== undefined) {
      const r = PageIcon.safeParse(page.icon);
      if (r.success) icon = r.data;
      else pageError(`icon: must be one of ${PAGE_ICONS.join(", ")}`);
    }

    let filters: PageFilter[] | undefined;
    if (page.filters !== undefined && !Array.isArray(page.filters)) pageError("filters: must be an array");
    if (Array.isArray(page.filters)) {
      filters = [];
      const seenFilterIds = new Set<string>();
      for (const rawFilter of page.filters as Record<string, unknown>[]) {
        const r = PageFilter.safeParse(rawFilter);
        if (!r.success) {
          const suffix = rawFilter.type === "select" ? shapeExample("select-filter") : "";
          pageError(`filters: ${r.error.issues[0]?.message ?? "invalid"}${suffix}`);
          continue;
        }
        if (seenFilterIds.has(r.data.id)) pageError(`duplicate filter id '${r.data.id}'`);
        seenFilterIds.add(r.data.id);
        for (const dataset of Object.keys(r.data.bind)) {
          if (!(dataset in datasets)) pageError(`filter '${r.data.id}': binds to unknown dataset '${dataset}'`);
        }
        filters.push(r.data);
      }
    }

    const hasIslands = Array.isArray(page.islands);
    const hasGroups = Array.isArray(page.groups);
    if (hasIslands === hasGroups) {
      pageError(
        hasIslands
          ? "a page declares either 'islands' or 'groups', not both"
          : "a page needs 'islands' or 'groups'",
      );
      normalizedPages.push({ id: pageId, layout: "grid", islands: [] });
      continue;
    }

    const base = {
      id: pageId,
      title: typeof page.title === "string" ? page.title : undefined,
      icon,
      filters,
      layout: "grid" as const,
    };

    if (hasIslands) {
      const islands = validateIslands(pageId, page.islands as Record<string, unknown>[], { index: 0 });
      normalizedPages.push({ ...base, islands: islands as IslandEntry[] });
      continue;
    }

    const seenGroupIds = new Set<string>();
    const normalizedGroups: Group[] = [];
    const counter = { index: 0 };
    for (const rawGroup of page.groups as Record<string, unknown>[]) {
      const groupId = typeof rawGroup.id === "string" ? rawGroup.id : "";
      if (!groupId) pageError("groups: every group needs a string 'id'");
      if (seenGroupIds.has(groupId)) pageError(`duplicate group id '${groupId}'`);
      seenGroupIds.add(groupId);
      const islands = Array.isArray(rawGroup.islands) ? (rawGroup.islands as Record<string, unknown>[]) : [];
      const normalized = validateIslands(pageId, islands, counter);
      normalizedGroups.push({
        id: groupId,
        title: typeof rawGroup.title === "string" ? rawGroup.title : undefined,
        islands: normalized as IslandEntry[],
      });
    }
    normalizedPages.push({ ...base, groups: normalizedGroups });
  }

  if (errors.length > 0) return { ok: false, errors, custom };

  const manifest: Manifest = {
    version: 1,
    title: String(root.title),
    icon: appIcon,
    datasets: datasets as Record<string, DatasetSpec>,
    pages: normalizedPages,
    actions: actions === undefined ? undefined : normalizedActions,
    connectors: connectors as Record<string, ConnectorSpec> | undefined,
    queries: queries === undefined ? undefined : normalizedQueries,
  };
  return { ok: true, manifest, errors, custom };
}

// --- Layout lint (advisory composition checks) ----------------------------------

export interface LayoutWarning {
  page: string;
  /** flat island index (the `IslandError.index` space), or -1 for a page-level finding */
  index: number;
  type: string;
  message: string;
}

/** Islands that only stretch into dead space past their recommended width (max < full). */
function isCompactIsland(type: IslandType): boolean {
  return ISLAND_MAX_SPAN[type] < 12;
}

/**
 * Advisory layout checks over an already-validated manifest — composition smells
 * that are a matter of taste, not correctness, so they surface as warnings, never
 * build-breaking errors. Pure and structure-only (reuses `flattenPageIslands`), so
 * the CLI's `validate` and the MCP edit loop can run the exact same checks and show
 * an agent the same guidance whichever path it edits through.
 */
export function lintManifest(manifest: Manifest): LayoutWarning[] {
  const warnings: LayoutWarning[] = [];

  for (const page of manifest.pages) {
    const flat = flattenPageIslands(page);

    const kpis = flat.filter((entry) => entry.island.type === "metric.kpi");
    const hasScorecard = flat.some((entry) => entry.island.type === "metric.scorecard");
    if (kpis.length === 1 && !hasScorecard) {
      warnings.push({
        page: page.id,
        index: kpis[0]!.index,
        type: "metric.kpi",
        message:
          "a standalone metric.kpi reads as sparse — group 2+ KPIs in a row, or switch to metric.scorecard for a tidy strip of related numbers",
      });
    }

    for (const { island, index } of flat) {
      const type = island.type as IslandType;
      if (!(type in ISLAND_MAX_SPAN)) continue;
      const span = (island as { span?: number }).span;
      if (typeof span !== "number") continue;
      const recommended = ISLAND_DEFAULT_SPAN[type];
      if (isCompactIsland(type) && span > recommended) {
        warnings.push({
          page: page.id,
          index,
          type,
          message: `${type} span ${span} is wider than its recommended ${recommended} — compact islands stretch into empty space, so ${recommended} usually reads better`,
        });
      }
    }
  }

  return warnings;
}

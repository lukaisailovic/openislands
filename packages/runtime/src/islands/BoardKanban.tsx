import { useCallback, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Banner, Text } from "@cloudflare/kumo";
import type { Row } from "@openislands/compiler";
import { NoData } from "../components/EmptyState.js";
import { useAppId } from "../client/useAppId.js";
import { invalidateDatasets } from "../client/useLiveUpdates.js";
import type { IslandRenderProps } from "../types.js";

export interface BoardSpec {
  key: string;
  column: string;
  titleField: string;
  columns?: string[];
  details?: string[];
}

export interface BoardCard {
  key: string;
  title: string;
  column: string;
  details: { field: string; value: string }[];
}

export interface BoardColumn {
  id: string;
  label: string;
  cards: BoardCard[];
}

/** Build ordered columns + cards from rows. Pure so tests assert without a DOM. */
export function buildBoard(spec: BoardSpec, rows: Row[]): BoardColumn[] {
  const detailFields = spec.details ?? [];
  const byColumn = new Map<string, BoardCard[]>();
  const seenOrder: string[] = [];

  for (const row of rows) {
    const col = String(row[spec.column] ?? "");
    if (!byColumn.has(col)) {
      byColumn.set(col, []);
      seenOrder.push(col);
    }
    byColumn.get(col)!.push({
      key: String(row[spec.key] ?? ""),
      title: String(row[spec.titleField] ?? ""),
      column: col,
      details: detailFields.map((field) => ({
        field,
        value: row[field] == null || row[field] === "" ? "" : String(row[field]),
      })),
    });
  }

  const declared = spec.columns ?? [];
  const orderedIds: string[] = [];
  for (const id of declared) {
    if (!orderedIds.includes(id)) orderedIds.push(id);
  }
  for (const id of seenOrder) {
    if (!orderedIds.includes(id)) orderedIds.push(id);
  }

  // Empty declared columns still render so the board skeleton stays stable.
  if (orderedIds.length === 0) return [];

  return orderedIds.map((id) => ({
    id,
    label: id || "(empty)",
    cards: byColumn.get(id) ?? [],
  }));
}

/** Match/set payload for moving a card into another column via an update action. */
export function planCardMove(
  keyField: string,
  cardKey: string,
  columnField: string,
  toColumn: string,
): { match: Record<string, unknown>; set: Record<string, unknown> } {
  return {
    match: { [keyField]: cardKey },
    set: { [columnField]: toColumn },
  };
}

function readSpec(config: IslandRenderProps["config"]): BoardSpec {
  return {
    key: config.key as string,
    column: config.column as string,
    titleField: config.titleField as string,
    columns: Array.isArray(config.columns) ? (config.columns as string[]) : undefined,
    details: Array.isArray(config.details) ? (config.details as string[]) : undefined,
  };
}

type SubmitResponse =
  | { ok: true }
  | { ok: false; error?: string; errors?: { message: string }[] };

async function postUpdate(
  appId: string,
  action: string,
  match: Record<string, unknown>,
  set: Record<string, unknown>,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`/api/action?app=${encodeURIComponent(appId)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, match, set }),
    });
  } catch {
    throw new Error("Couldn't reach the server.");
  }
  const body = (await res.json().catch(() => ({ ok: false }))) as SubmitResponse;
  if (res.ok && body.ok) return;
  const message =
    (!body.ok && body.error) ||
    (!body.ok && body.errors?.[0]?.message) ||
    `Couldn't move card (${res.status})`;
  throw new Error(message);
}

function CardView({
  card,
  canMove,
  columnIds,
  onMove,
  dragging,
}: {
  card: BoardCard;
  canMove: boolean;
  columnIds: string[];
  onMove: (cardKey: string, toColumn: string) => void;
  dragging: boolean;
}) {
  return (
    <article
      className={`rounded-md border border-kumo-hairline bg-kumo-base px-3 py-2 shadow-sm ${
        canMove ? "cursor-grab active:cursor-grabbing" : ""
      } ${dragging ? "opacity-50" : ""}`}
      draggable={canMove}
      onDragStart={
        canMove
          ? (event) => {
              event.dataTransfer.setData("text/oi-card", card.key);
              event.dataTransfer.setData("text/oi-from-column", card.column);
              event.dataTransfer.effectAllowed = "move";
            }
          : undefined
      }
    >
      <Text size="sm" DANGEROUS_className="font-medium text-kumo-strong">
        {card.title || card.key || "Untitled"}
      </Text>
      {card.details
        .filter((d) => d.value !== "")
        .map((d) => (
          <Text key={d.field} size="xs" variant="secondary" DANGEROUS_className="mt-0.5 block">
            {d.field.replace(/[_-]+/g, " ")}: {d.value}
          </Text>
        ))}
      {canMove && columnIds.length > 1 ? (
        <label className="mt-2 flex items-center gap-1">
          <span className="sr-only">Move {card.title || card.key} to column</span>
          <select
            className="w-full rounded border border-kumo-hairline bg-kumo-base px-1.5 py-1 text-xs text-kumo-strong"
            value={card.column}
            aria-label={`Move ${card.title || card.key} to column`}
            onChange={(event) => {
              const next = event.target.value;
              if (next !== card.column) onMove(card.key, next);
            }}
          >
            {columnIds.map((id) => (
              <option key={id || "__empty"} value={id}>
                {id || "(empty)"}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </article>
  );
}

function ColumnView({
  column,
  canMove,
  columnIds,
  onMove,
  onDropCard,
  dragOver,
  setDragOver,
  draggingKey,
}: {
  column: BoardColumn;
  canMove: boolean;
  columnIds: string[];
  onMove: (cardKey: string, toColumn: string) => void;
  onDropCard: (cardKey: string, toColumn: string) => void;
  dragOver: boolean;
  setDragOver: (id: string | null) => void;
  draggingKey: string | null;
}) {
  return (
    <section
      className={`flex w-72 shrink-0 flex-col rounded-lg border border-kumo-hairline bg-kumo-recessed/40 ${
        dragOver ? "ring-2 ring-kumo-accent/40" : ""
      }`}
      onDragOver={
        canMove
          ? (event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              setDragOver(column.id);
            }
          : undefined
      }
      onDragLeave={
        canMove
          ? () => {
              setDragOver(null);
            }
          : undefined
      }
      onDrop={
        canMove
          ? (event) => {
              event.preventDefault();
              setDragOver(null);
              const cardKey = event.dataTransfer.getData("text/oi-card");
              if (cardKey) onDropCard(cardKey, column.id);
            }
          : undefined
      }
    >
      <header className="flex items-center justify-between gap-2 border-b border-kumo-hairline px-3 py-2">
        <Text size="xs" DANGEROUS_className="font-medium uppercase tracking-wide text-kumo-subtle">
          {column.label}
        </Text>
        <Text size="xs" variant="secondary">
          {column.cards.length}
        </Text>
      </header>
      <div className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto p-2">
        {column.cards.map((card) => (
          <CardView
            key={card.key || `${column.id}-${card.title}`}
            card={card}
            canMove={canMove}
            columnIds={columnIds}
            onMove={onMove}
            dragging={draggingKey === card.key}
          />
        ))}
        {column.cards.length === 0 ? (
          <Text size="xs" variant="secondary" DANGEROUS_className="px-1 py-3 text-center">
            No cards
          </Text>
        ) : null}
      </div>
    </section>
  );
}

/**
 * Full-bleed kanban board: rows grouped by a column field, cards move via an
 * update action (HTML5 drag + select for keyboard). Sibling to content.editor's
 * workspace surface — no IslandCard chrome.
 */
export function BoardKanban({ config, data }: IslandRenderProps) {
  const appId = useAppId();
  const queryClient = useQueryClient();
  const spec = useMemo(() => readSpec(config), [config]);
  const action = typeof config.action === "string" ? config.action : "";
  const readOnly = config.readOnly === true || !action;
  const dataset = typeof config.dataset === "string" ? config.dataset : "";
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const board = useMemo(() => buildBoard(spec, data?.rows ?? []), [spec, data?.rows]);
  const columnIds = useMemo(() => board.map((c) => c.id), [board]);

  const mutation = useMutation({
    mutationFn: ({ cardKey, toColumn }: { cardKey: string; toColumn: string }) => {
      const payload = planCardMove(spec.key, cardKey, spec.column, toColumn);
      return postUpdate(appId, action, payload.match, payload.set);
    },
    onSuccess: () => {
      setError(null);
      if (dataset) invalidateDatasets(queryClient, [dataset], appId);
    },
    onError: (err: Error) => setError(err.message),
  });

  const moveCard = useCallback(
    (cardKey: string, toColumn: string) => {
      if (readOnly || !cardKey) return;
      const from = board.flatMap((c) => c.cards).find((c) => c.key === cardKey);
      if (!from || from.column === toColumn) return;
      mutation.mutate({ cardKey, toColumn });
    },
    [readOnly, board, mutation],
  );

  if (!spec.key || !spec.column || !spec.titleField) {
    return <Banner variant="error" description="board.kanban needs key, column, and titleField." />;
  }

  if (!data || data.rows.length === 0) {
    if ((spec.columns?.length ?? 0) > 0) {
      // Still show empty declared columns so the skeleton is visible.
    } else {
      return <NoData />;
    }
  }

  const canMove = !readOnly && !mutation.isPending;
  const title = typeof config.title === "string" ? config.title : null;

  return (
    <div className="flex h-[calc(100vh-9rem)] min-h-[28rem] flex-col overflow-hidden rounded-lg border border-kumo-hairline bg-kumo-base">
      <header className="flex items-center justify-between gap-2 border-b border-kumo-hairline px-4 py-2">
        <Text size="sm" DANGEROUS_className="font-medium text-kumo-strong">
          {title ?? "Board"}
        </Text>
        {readOnly ? (
          <Text size="xs" variant="secondary">
            View only
          </Text>
        ) : mutation.isPending ? (
          <Text size="xs" variant="secondary">
            Saving…
          </Text>
        ) : null}
      </header>
      {error ? (
        <div className="px-4 pt-2">
          <Banner variant="error" description={error} />
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto p-3">
        {board.map((column) => (
          <ColumnView
            key={column.id || "__empty"}
            column={column}
            canMove={canMove}
            columnIds={columnIds}
            onMove={moveCard}
            onDropCard={moveCard}
            dragOver={dragOver === column.id}
            setDragOver={setDragOver}
            draggingKey={null}
          />
        ))}
        {board.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <NoData />
          </div>
        ) : null}
      </div>
    </div>
  );
}
